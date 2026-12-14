/**
 * Minimal Seerr HTTP client (port of W/api/seerr/SeerrApiClient.kt for a browser). Web deviation (owner, 2026-12-11):
 * nobody signs in to Seerr. Every call goes to our own server (/wh-api/seerr), which checks the person's Jellyfin
 * sign-in and asks Seerr as their own account (docs/spec/auth/seerr-no-sign-in-plan.md); no Seerr cookie and no Seerr
 * key ever reach the browser. Pictures come through the deployment's picture-only proxy (`seerrProxyPath`).
 */
import { rfc3986Query } from '../../lib/seerrQuery'
import { getAppConfig } from '../config'
import { getSession } from '../session'

/** Default dev proxy (vite.config.ts) used only by the dev server when config.json names none. */
const DEV_PROXY_PATH = '/seerr-proxy'

/** Same-origin path of the Seerr picture proxy (posters, avatars), or null when this deployment has none. */
export function seerrProxyPath(): string | null {
  const configured = getAppConfig().seerrProxyPath
  const path = configured ?? (import.meta.env.DEV ? DEV_PROXY_PATH : null)
  if (!path) return null
  // Only same-origin paths: an absolute URL would be a cross-origin request Seerr cannot answer.
  if (!path.startsWith('/') || path.startsWith('//')) return null
  return path.replace(/\/+$/, '')
}

const SEERR_SERVER_BASE = '/wh-api/seerr'

/** This deployment has Request content: our server stands between the app and Seerr (/config.json `seerrServer`). */
export function seerrViaServer(): boolean {
  return getAppConfig().seerrServer === true
}

/** HTTP error from Seerr. `response.status` matches the shape the shared QueryClient retry rule reads. */
export class SeerrError extends Error {
  readonly status: number
  readonly response: { status: number }
  readonly body: unknown
  constructor(status: number, message: string, body?: unknown) {
    super(message)
    this.name = 'SeerrError'
    this.status = status
    this.response = { status }
    this.body = body
  }
}

/** Our own server's reason (`{ code }`: no_seerr_account, no_password, not_configured…); null when it gave none. */
export function serverCode(e: unknown): string | null {
  if (!(e instanceof SeerrError) || !e.body || typeof e.body !== 'object') return null
  const code = (e.body as { code?: unknown }).code
  return typeof code === 'string' ? code : null
}

export const isAuthError = (e: unknown): boolean => e instanceof SeerrError && (e.status === 401 || e.status === 403)

type QueryValue = string | number | boolean | null | undefined
export type SeerrQuery = Record<string, QueryValue>

export interface SeerrRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  query?: SeerrQuery
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
}

export function buildSeerrUrl(path: string, query?: SeerrQuery): string {
  if (!seerrViaServer()) throw new SeerrError(0, 'Seerr is not available on this deployment')
  // Seerr rejects '+' for a space ("must be url encoded"), so not URLSearchParams: percent-encode like
  // upstream's generated OpenAPI client (%20).
  const set = Object.entries(query ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
  const qs = rfc3986Query(set.map(([k, v]) => [k, String(v)] as const))
  return `${SEERR_SERVER_BASE}${path}${qs ? `?${qs}` : ''}`
}

function messageOf(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>
    const m = b.message ?? b.error
    if (typeof m === 'string' && m.trim()) return m
  }
  return fallback
}

/**
 * One signal that aborts when any of `signals` does. `AbortSignal.any` needs Safari 17.4 (the baseline is 16.4):
 * older engines get a controller that follows every signal.
 */
export function anySignal(signals: AbortSignal[]): AbortSignal | undefined {
  if (signals.length <= 1) return signals[0]
  if (typeof AbortSignal.any === 'function') return AbortSignal.any(signals)
  const all = new AbortController()
  for (const s of signals) {
    if (s.aborted) {
      all.abort(s.reason)
      break
    }
    s.addEventListener('abort', () => all.abort(s.reason), { once: true, signal: all.signal })
  }
  return all.signal
}

/** Performs one Seerr API call and parses the JSON answer. Throws SeerrError on any non-2xx status. */
export async function seerrFetch<T>(path: string, opts: SeerrRequestOptions = {}): Promise<T> {
  const url = buildSeerrUrl(path, opts.query)
  // the person's Jellyfin sign-in, never a Seerr key or cookie
  const auth = getSession()?.api.authorizationHeader
  if (!auth) throw new SeerrError(401, 'Not signed in')
  const headers: Record<string, string> = { Accept: 'application/json', Authorization: auth }
  let body: string | undefined
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    // Null fields are left out, as upstream's generated client does: Seerr's request validator rejects
    // `"serverId": null` with 400.
    body = JSON.stringify(opts.body, (_k, v: unknown) => (v === null ? undefined : v))
  }
  const signals = [opts.signal, opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined].filter(
    (s): s is AbortSignal => !!s,
  )
  let res: Response
  try {
    res = await fetch(url, {
      method: opts.method ?? 'GET',
      headers,
      body,
      // our server uses no cookies: Seerr's or other services' cookies on this host name stay out of it
      credentials: 'omit',
      signal: anySignal(signals),
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError' && opts.signal?.aborted) throw e
    throw new SeerrError(0, e instanceof Error ? e.message : String(e))
  }
  const type = res.headers.get('content-type') ?? ''
  const isJson = type.includes('application/json')
  let parsed: unknown = undefined
  if (res.status !== 204) {
    try {
      parsed = isJson ? await res.json() : await res.text()
    } catch {
      parsed = undefined
    }
  }
  if (!res.ok) throw new SeerrError(res.status, messageOf(parsed, `HTTP ${res.status}`), parsed)
  // A missing route usually answers with the SPA's index.html: treat that as "no Seerr here".
  if (res.status !== 204 && !isJson && parsed !== '') throw new SeerrError(502, 'Request content returned a non-JSON response')
  return parsed as T
}
