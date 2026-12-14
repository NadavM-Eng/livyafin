import type { Context } from 'hono'
import { SEERR_MOUNT, type ServerConfig } from './config.ts'
import { remoteAddress, requestHosts, requestIsHttps } from './requestInfo.ts'

/**
 * Seerr's pictures (posters, backdrops, avatars) from ONE Seerr instance (SEERR_URL): GET and HEAD under its image and
 * avatar proxies, nothing else. The target is never derived from the request: only the path below the mount and the
 * query string are forwarded. The app reaches Seerr's API only through /wh-api/seerr (server/seerrAccess), and no
 * cookie passes here either way, so Seerr's own sign-in, which lets an account without a password into Seerr past
 * every check of ours, is never reachable through us (owner, 2026-12-11: the per-person Seerr sign-in is gone; the
 * full proxy it needed is in archive/seerr-per-person-sign-in/).
 */

const IMAGE_PREFIXES = ['/imageproxy/', '/avatarproxy/']
const METHODS = new Set(['GET', 'HEAD'])
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'trailers',
  'transfer-encoding',
  'upgrade',
])
// Never forwarded upstream: set by us or meaningless/unsafe for the upstream hop.
const DROP_REQUEST = new Set(['cookie', 'authorization', 'x-emby-token', 'x-emby-authorization', 'x-mediabrowser-token', 'host', 'content-length', 'origin', 'referer', 'accept-encoding', 'x-forwarded-for', 'x-forwarded-proto', 'x-forwarded-host', 'x-forwarded-port', 'forwarded', 'x-real-ip'])
const DROP_RESPONSE = new Set(['set-cookie', 'content-encoding', 'server', 'x-powered-by', 'content-security-policy', 'content-security-policy-report-only', 'strict-transport-security', 'access-control-allow-origin', 'access-control-allow-credentials', 'access-control-allow-headers', 'access-control-allow-methods', 'access-control-expose-headers', 'public-key-pins'])

function json(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/** Path below the mount, or null when it must not be forwarded. */
export function resolveUpstreamPath(pathname: string): string | null {
  if (pathname !== SEERR_MOUNT && !pathname.startsWith(`${SEERR_MOUNT}/`)) return null
  const rest = pathname.slice(SEERR_MOUNT.length)
  // Encoded separators / dots / NUL / backslashes are how traversal gets past a prefix check.
  if (/%(2e|2f|5c|00)/i.test(rest) || rest.includes('\\') || rest.includes('\0')) return null
  if (rest.split('/').some((s) => s === '.' || s === '..')) return null
  if (rest.includes('//')) return null
  if (!IMAGE_PREFIXES.some((p) => rest.startsWith(p))) return null
  return rest
}

export function buildUpstreamUrl(base: string, rest: string, search: string): URL | null {
  const b = new URL(base)
  let u: URL
  try {
    u = new URL(base + rest + search)
  } catch {
    return null
  }
  const prefix = b.pathname.replace(/\/+$/, '')
  if (u.origin !== b.origin || !(u.pathname === prefix || u.pathname.startsWith(`${prefix}/`))) return null
  return u
}

/**
 * For the dev server's proxy (vite.config.ts): what production forwards for this request path and query (the checked
 * path below the mount, then the query), or null where production answers 404.
 */
export function checkedPicturePath(raw: string): string | null {
  const u = new URL(raw, 'http://dev.invalid')
  const rest = resolveUpstreamPath(u.pathname)
  return rest === null ? null : `${rest}${u.search}`
}

/** Redirects must stay inside the proxy and never name the Seerr origin. */
export function rewriteLocation(location: string, upstream: URL, base: string): string {
  const prefix = new URL(base).pathname.replace(/\/+$/, '')
  let target: URL
  try {
    target = new URL(location, upstream)
  } catch {
    return SEERR_MOUNT + '/'
  }
  if (target.origin !== upstream.origin) return location
  let path = target.pathname
  if (prefix && path.startsWith(prefix)) path = path.slice(prefix.length)
  return `${SEERR_MOUNT}${path}${target.search}${target.hash}`
}

export function createSeerrProxy(cfg: ServerConfig) {
  const base = cfg.seerrUrl
  const forward = async (c: Context): Promise<Response> => {
    if (!base) return json(404, 'seerr_not_configured')
    const method = c.req.method
    if (!METHODS.has(method)) return json(405, 'method_not_allowed')

    const url = new URL(c.req.url)
    const rest = resolveUpstreamPath(url.pathname)
    if (rest === null) return json(404, 'not_found')
    const target = buildUpstreamUrl(base, rest, url.search)
    if (!target) return json(400, 'bad_request')

    const connectionTokens = (c.req.header('connection') ?? '').split(',').map((t) => t.trim().toLowerCase())
    const headers = new Headers()
    for (const [k, v] of c.req.raw.headers) {
      const key = k.toLowerCase()
      if (HOP_BY_HOP.has(key) || DROP_REQUEST.has(key) || connectionTokens.includes(key)) continue
      headers.set(k, v)
    }
    headers.set('host', target.host)
    headers.set('accept-encoding', 'identity')
    const https = requestIsHttps(c, cfg)
    const peer = remoteAddress(c)
    const prior = cfg.trustProxy ? c.req.header('x-forwarded-for') : undefined
    const xff = [prior, peer].filter(Boolean).join(', ')
    if (xff) headers.set('x-forwarded-for', xff)
    headers.set('x-forwarded-proto', https ? 'https' : 'http')
    const fwdHost = requestHosts(c, cfg).at(-1)
    if (fwdHost) headers.set('x-forwarded-host', fwdHost)

    // The timeout covers waiting for the response headers only; a body that is already streaming is not cut off.
    const ac = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      ac.abort()
    }, cfg.upstreamTimeoutMs)
    const signal = AbortSignal.any([ac.signal, c.req.raw.signal])
    let res: Response
    try {
      res = await fetch(target, { method, headers, redirect: 'manual', signal })
    } catch {
      if (timedOut) return json(504, 'upstream_timeout')
      return json(502, 'upstream_unavailable')
    } finally {
      clearTimeout(timer)
    }

    const out = new Headers()
    const resTokens = (res.headers.get('connection') ?? '').split(',').map((t) => t.trim().toLowerCase())
    const decoded = res.headers.has('content-encoding') // fetch already decoded it: length no longer matches
    for (const [k, v] of res.headers) {
      const key = k.toLowerCase()
      if (decoded && key === 'content-length') continue
      if (HOP_BY_HOP.has(key) || DROP_RESPONSE.has(key) || resTokens.includes(key)) continue
      out.set(k, v)
    }
    const loc = res.headers.get('location')
    if (loc) out.set('location', rewriteLocation(loc, target, base))
    // Whatever Seerr returns is rendered on the app's origin (where Jellyfin tokens live): never let it run script.
    out.set('content-security-policy', "default-src 'none'; sandbox")
    out.set('x-content-type-options', 'nosniff')
    if (!out.has('cache-control')) out.set('cache-control', 'no-store')
    const nullBody = method === 'HEAD' || res.status === 204 || res.status === 304
    return new Response(nullBody ? null : res.body, { status: res.status, headers: out })
  }

  return async (c: Context): Promise<Response> => {
    const res = await forward(c)
    // The per-person sign-in left Seerr's session cookie on this path in some browsers. It is HttpOnly, so the app cannot
    // clear it: expire it on any answer it comes back with, a refusal too (an old tab asks /api/v1 first; review 21, S1).
    // Seerr itself keeps that session until it ends.
    if (!/(?:^|;\s*)connect\.sid=/.test(c.req.header('cookie') ?? '')) return res
    const headers = new Headers(res.headers)
    headers.append('set-cookie', `connect.sid=; Path=${SEERR_MOUNT}; Max-Age=0; HttpOnly; SameSite=Lax${requestIsHttps(c, cfg) ? '; Secure' : ''}`)
    return new Response(res.body, { status: res.status, headers })
  }
}
