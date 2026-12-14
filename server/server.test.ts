import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { serve } from '@hono/node-server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app.ts'
import { loadConfig, type ServerConfig } from './config.ts'
import { buildUpstreamUrl, checkedPicturePath, resolveUpstreamPath, rewriteLocation } from './seerrProxy.ts'
import { PLUGIN_HOST_CSP } from './security.ts'

interface Seen {
  method?: string
  url?: string
  headers: IncomingMessage['headers']
  bodyBytes: number
}

let upstream: Server
let upstreamUrl: string
let app: Server
let base: string
let dist: string
let last: Seen
const hang = new Set<() => void>()

async function drain(req: IncomingMessage): Promise<number> {
  let n = 0
  try {
    for await (const chunk of req) n += (chunk as Buffer).length
  } catch {
    // the proxy aborted the upstream request (size limit / timeout)
  }
  return n
}

function startApp(cfg: ServerConfig): Promise<Server> {
  return new Promise((res) => {
    const s = serve({ fetch: createApp(cfg).fetch, port: 0, hostname: '127.0.0.1' }, () => res(s as unknown as Server))
  })
}

beforeAll(async () => {
  upstream = createServer(async (req, res) => {
    const bodyBytes = await drain(req)
    last = { method: req.method, url: req.url, headers: req.headers, bodyBytes }
    const u = req.url ?? ''
    if (u.startsWith('/imageproxy/headers')) {
      res.writeHead(200, {
        'content-type': 'application/json',
        'set-cookie': ['connect.sid=abc123; Path=/; Domain=seerr.internal; HttpOnly; Secure; SameSite=None; Max-Age=60', 'locale=en; Path=/api'],
        connection: 'x-secret',
        'x-secret': 'hidden',
        'keep-alive': 'timeout=5',
        'access-control-allow-origin': '*',
        'content-security-policy': 'script-src *',
      })
      res.end('{"ok":true}')
    } else if (u.startsWith('/imageproxy/redirect')) {
      res.writeHead(302, { location: `${upstreamUrl}/imageproxy/landed?x=1` })
      res.end()
    } else if (u.startsWith('/imageproxy/slowbody')) {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.write('a')
      setTimeout(() => res.end('b'), 1600)
    } else if (u.startsWith('/imageproxy/hang')) {
      const t = setTimeout(() => res.end('late'), 5000)
      hang.add(() => clearTimeout(t))
    } else if (u.startsWith('/imageproxy/tmdb/')) {
      res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': '3' })
      res.end(Buffer.from([1, 2, 3]))
    } else {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ path: u, bodyBytes }))
    }
  })
  await new Promise<void>((r) => upstream.listen(0, '127.0.0.1', r))
  upstreamUrl = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`

  dist = mkdtempSync(join(tmpdir(), 'ww-dist-'))
  mkdirSync(join(dist, 'assets'))
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>spa</title>')
  writeFileSync(join(dist, 'assets', 'app-abc123.js'), 'console.log(1)')
  // precompressed at build time (vite.config.ts precompressAssets)
  writeFileSync(join(dist, 'assets', 'pre-def456.js'), 'console.log(2)')
  writeFileSync(join(dist, 'assets', 'pre-def456.js.br'), brotliCompressSync('console.log(2)'))
  writeFileSync(join(dist, 'assets', 'pre-def456.js.gz'), gzipSync('console.log(2)'))
  writeFileSync(join(dist, 'config.json'), '{"serverName":"Fallback","seerrProxyPath":"/old"}')
  writeFileSync(join(dist, '.secret'), 'x')
  writeFileSync(join(dist, 'manifest.webmanifest'), '{"name":"Wholphin Web"}')
  mkdirSync(join(dist, 'icons'))
  writeFileSync(join(dist, 'icons', 'icon-192.png'), 'png')
  mkdirSync(join(dist, 'admin-plugin-host'))
  writeFileSync(join(dist, 'admin-plugin-host', 'index.html'), '<!doctype html><title>host</title>')
  writeFileSync(join(dist, 'admin-plugin-host', 'host.js'), 'void 0')

  const cfg = loadConfig({
    DIST_DIR: dist,
    JELLYFIN_URL: 'https://jf.example.com/',
    SEERR_URL: `${upstreamUrl}/`,
    SEERR_TIMEOUT_SECONDS: '1',
  })
  app = await startApp(cfg)
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`
})

afterAll(() => {
  for (const f of hang) f()
  app.closeAllConnections()
  upstream.closeAllConnections()
  app.close()
  upstream.close()
})

describe('static + config', () => {
  it('serves index.html with no-cache and security headers, and hashed assets immutable', async () => {
    const r = await fetch(`${base}/`)
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-cache')
    const csp = r.headers.get('content-security-policy')!
    expect(csp).toContain('connect-src')
    expect(csp).toContain('https://jf.example.com')
    expect(csp).toContain('wss://jf.example.com')
    // the on-device voice search model (Brave, Firefox) downloads from the model hub after the viewer agrees
    expect(csp.split('; ').find((d) => d.startsWith('connect-src '))).toContain('https://huggingface.co https://*.huggingface.co https://*.hf.co')
    expect(r.headers.get('x-content-type-options')).toBe('nosniff')
    // the microphone is allowed for the app's own origin only (voice search); the rest stays off
    expect(r.headers.get('permissions-policy')).toBe('camera=(), microphone=(self), geolocation=(), payment=(), usb=()')
    const a = await fetch(`${base}/assets/app-abc123.js`)
    expect(a.headers.get('cache-control')).toContain('immutable')
    expect(a.headers.get('content-type')).toContain('javascript')
  })
  it('falls back to index.html for client routes, 404s missing files and dotfiles', async () => {
    expect(await (await fetch(`${base}/item/123/some/deep`)).text()).toContain('<title>spa</title>')
    expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404)
    expect((await fetch(`${base}/nope.png`)).status).toBe(404)
    expect((await fetch(`${base}/.secret`)).status).toBe(404)
    expect(await (await fetch(`${base}/%2e%2e/%2e%2e/etc/passwd`)).text()).toContain('<title>spa</title>')
  })
  it('serves the web app manifest and its icons with their types and the security headers', async () => {
    const m = await fetch(`${base}/manifest.webmanifest`)
    expect(m.status).toBe(200)
    expect(m.headers.get('content-type')).toContain('application/manifest+json')
    expect(m.headers.get('content-security-policy')).toContain("manifest-src 'self'")
    const i = await fetch(`${base}/icons/icon-192.png`)
    expect(i.status).toBe(200)
    expect(i.headers.get('content-type')).toBe('image/png')
    expect(i.headers.get('x-content-type-options')).toBe('nosniff')
  })
  it('answers conditional requests and health', async () => {
    const first = await fetch(`${base}/`)
    const again = await fetch(`${base}/`, { headers: { 'if-none-match': first.headers.get('etag')! } })
    expect(again.status).toBe(304)
    expect(await (await fetch(`${base}/healthz`)).json()).toEqual({ status: 'ok' })
  })
  it('publishes env over dist/config.json', async () => {
    const j = await (await fetch(`${base}/config.json`)).json()
    expect(j).toEqual({ serverName: 'Fallback', serverUrl: 'https://jf.example.com', seerrProxyPath: '/seerr-proxy' })
  })
  it('sets HSTS only for https requests (via X-Forwarded-Proto)', async () => {
    expect((await fetch(`${base}/`)).headers.get('strict-transport-security')).toBeNull()
    const r = await fetch(`${base}/`, { headers: { 'x-forwarded-proto': 'https' } })
    expect(r.headers.get('strict-transport-security')).toContain('max-age')
  })
})

describe('the plugin settings host', () => {
  it('gets its own policy: no network, inline and Blob scripts, framed by the app only, sandboxed', async () => {
    for (const path of ['/admin-plugin-host/index.html', '/admin-plugin-host/host.js']) {
      const csp = (await fetch(`${base}${path}`)).headers.get('content-security-policy')!
      expect(csp).toBe(PLUGIN_HOST_CSP)
      expect(csp).toContain("connect-src 'none'")
      expect(csp).toContain("frame-ancestors 'self'")
      expect(csp).toContain('sandbox allow-scripts allow-forms')
      expect(csp).not.toContain('https://jf.example.com')
    }
  })
  it('every other path keeps the app policy, which forbids framing and inline scripts', async () => {
    for (const path of ['/', '/admin/plugins', '/admin-plugin-hostile', '/assets/app-abc123.js']) {
      const csp = (await fetch(`${base}${path}`)).headers.get('content-security-policy')!
      expect(csp).toContain("frame-ancestors 'none'")
      expect(csp).not.toContain("frame-ancestors 'self'")
      expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'")
      expect(csp).not.toContain("'unsafe-inline' blob:")
    }
  })
  it('lets the app show the official plugin catalogue pictures, and only from that host', async () => {
    const csp = (await fetch(`${base}/`)).headers.get('content-security-policy')!
    const img = csp.split('; ').find((d) => d.startsWith('img-src '))!
    expect(img).toContain('https://repo.jellyfin.org')
    // the calendar's posters for titles not yet in the library (Jellyfin Enhanced sends TheTVDB artwork links)
    expect(img).toContain('https://artworks.thetvdb.com')
    expect(img).not.toMatch(/(^| )https:( |$)/)
  })
})

describe('config from dist', () => {
  it('narrows the CSP to a serverUrl baked into dist/config.json', () => {
    const d = mkdtempSync(join(tmpdir(), 'ww-dist2-'))
    writeFileSync(join(d, 'config.json'), '{"serverUrl":"http://from-dist.example"}')
    expect(loadConfig({ DIST_DIR: d }).jellyfinUrl).toBe('http://from-dist.example')
  })

  it('refuses a DATA_DIR that is dist or inside it (its files would be served); a folder beside it is fine', () => {
    const d = mkdtempSync(join(tmpdir(), 'ww-dist3-'))
    for (const inside of [d, join(d, 'data'), join(d, '..cache'), join(d, 'a', 'b')]) {
      expect(() => loadConfig({ DIST_DIR: d, DATA_DIR: inside }), inside).toThrow(/outside the dist folder/)
    }
    // Windows paths compare without case
    if (process.platform === 'win32') expect(() => loadConfig({ DIST_DIR: d, DATA_DIR: join(d.toUpperCase(), 'data') })).toThrow(/outside the dist folder/)
    expect(loadConfig({ DIST_DIR: d, DATA_DIR: `${d}-data` }).dataDir).toBe(`${d}-data`)
    expect(loadConfig({ DIST_DIR: d, DATA_DIR: join(d, '..', 'data') }).dataDir).toBe(join(d, '..', 'data'))
  })

  it('names the feature and its file when DATA_DIR is missing, and wants it absolute', () => {
    const d = mkdtempSync(join(tmpdir(), 'ww-dist4-'))
    const on = { DIST_DIR: d, JELLYFIN_URL: 'http://jf.example', SETTINGS_DEFAULTS_ENABLED: '1' }
    expect(() => loadConfig(on)).toThrow('SETTINGS_DEFAULTS_ENABLED needs DATA_DIR (a folder for settings.json, outside dist/)')
    expect(() => loadConfig({ ...on, DATA_DIR: 'relative-data' })).toThrow('DATA_DIR must be an absolute path')
  })
})

describe('seerr proxy: pictures only', () => {
  it('forwards no cookie and no auth headers', async () => {
    await fetch(`${base}/seerr-proxy/imageproxy/tmdb/x.jpg`, {
      headers: { cookie: 'a=1; connect.sid=s1; b=2', authorization: 'Bearer z', 'x-emby-token': 't' },
    })
    expect(last.headers.cookie).toBeUndefined()
    expect(last.headers.authorization).toBeUndefined()
    expect(last.headers['x-emby-token']).toBeUndefined()
  })

  it('does not cut a streaming body off at the header timeout', async () => {
    const r = await fetch(`${base}/seerr-proxy/imageproxy/slowbody`)
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('ab')
  })

  it('passes no Set-Cookie, strips hop-by-hop and upstream CORS/CSP headers', async () => {
    const r = await fetch(`${base}/seerr-proxy/imageproxy/headers`, { headers: { cookie: 'other=1', origin: base } })
    expect(r.status).toBe(200)
    expect(r.headers.getSetCookie()).toEqual([])
    expect(r.headers.get('x-secret')).toBeNull()
    expect(r.headers.get('access-control-allow-origin')).toBeNull()
    expect(r.headers.get('content-security-policy')).toContain('sandbox')
    expect(last.headers.cookie).toBeUndefined()
    expect(last.headers.origin).toBeUndefined()
    expect(last.headers.host).toBe(upstreamUrl.replace('http://', ''))
    expect(last.headers['x-forwarded-proto']).toBe('http')
    expect(last.headers['x-forwarded-host']).toBe(base.replace('http://', ''))
    expect(last.headers['x-forwarded-for']).toContain('127.0.0.1')
  })
  it('expires the old Seerr session cookie the first time it comes back, and sends it on to nobody', async () => {
    const r = await fetch(`${base}/seerr-proxy/imageproxy/headers`, { headers: { cookie: 'a=1; connect.sid=old' } })
    expect(r.headers.getSetCookie()).toEqual(['connect.sid=; Path=/seerr-proxy; Max-Age=0; HttpOnly; SameSite=Lax'])
    expect(last.headers.cookie).toBeUndefined()
    const s = await fetch(`${base}/seerr-proxy/imageproxy/tmdb/x.jpg`, { headers: { cookie: 'connect.sid=old', 'x-forwarded-proto': 'https' } })
    expect(s.headers.getSetCookie()[0]).toContain('; Secure')
  })
  it('expires it on a refusal too: an old tab asks Seerr’s API before any picture (review 21, S1)', async () => {
    const expired = 'connect.sid=; Path=/seerr-proxy; Max-Age=0; HttpOnly; SameSite=Lax'
    const api = await fetch(`${base}/seerr-proxy/api/v1/auth/me`, { headers: { cookie: 'connect.sid=old' } })
    expect(api.status).toBe(404)
    expect(api.headers.getSetCookie()).toEqual([expired])
    const post = await fetch(`${base}/seerr-proxy/api/v1/request`, { method: 'POST', headers: { cookie: 'connect.sid=old' }, body: 'x' })
    expect(post.status).toBe(405)
    expect(post.headers.getSetCookie()).toEqual([expired])
    // and only when the browser still has it
    expect((await fetch(`${base}/seerr-proxy/api/v1/auth/me`)).headers.getSetCookie()).toEqual([])
  })
  it('does not trust forwarded headers from the client for XFF when TRUST_PROXY is off', async () => {
    const s = await startApp(loadConfig({ DIST_DIR: dist, SEERR_URL: upstreamUrl, TRUST_PROXY: 'false' }))
    const b = `http://127.0.0.1:${(s.address() as AddressInfo).port}`
    await fetch(`${b}/seerr-proxy/avatarproxy/x`, { headers: { 'x-forwarded-for': '6.6.6.6', 'x-forwarded-proto': 'https' } })
    expect(last.headers['x-forwarded-for']).toBe('127.0.0.1')
    expect(last.headers['x-forwarded-proto']).toBe('http')
    s.close()
  })
  it('passes query strings and pictures through', async () => {
    const r = await fetch(`${base}/seerr-proxy/avatarproxy/7?size=a%20b&page=2`)
    expect(((await r.json()) as { path: string }).path).toBe('/avatarproxy/7?size=a%20b&page=2')
    const img = await fetch(`${base}/seerr-proxy/imageproxy/tmdb/t/p/w500/x.jpg`)
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
    expect(img.headers.get('content-type')).toBe('image/jpeg')
  })
  it('rewrites redirects so the upstream origin never leaks', async () => {
    const r = await fetch(`${base}/seerr-proxy/imageproxy/redirect`, { redirect: 'manual' })
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('/seerr-proxy/imageproxy/landed?x=1')
  })
  it('never reaches Seerr’s API (its own sign-in least of all), its web UI, or a traversal', async () => {
    last = { headers: {}, bodyBytes: 0 }
    for (const p of ['/seerr-proxy/api/v1/auth/jellyfin', '/seerr-proxy/api/v1/auth/me', '/seerr-proxy/api/v1/status', '/seerr-proxy/login', '/seerr-proxy/imageproxy/../api/v1/status', '/seerr-proxy/imageproxy/%2e%2e/secret', '/seerr-proxy/imageproxy/..%2fsecret', '/seerr-proxy/imageproxy/a%5cb', '/seerr-proxy//evil.example/imageproxy/x', '/seerr-proxy/%00']) {
      const r = await fetch(`${base}${p}`)
      expect(r.status, p).not.toBe(200)
      expect(r.headers.get('content-type') ?? '', p).not.toContain('text/html')
    }
    expect(last.url).toBeUndefined()
  })
  it('answers GET and HEAD only: no body ever goes to Seerr', async () => {
    last = { headers: {}, bodyBytes: 0 }
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const r = await fetch(`${base}/seerr-proxy/imageproxy/tmdb/x.jpg`, { method, body: 'x' })
      expect(r.status, method).toBe(405)
    }
    expect((await fetch(`${base}/seerr-proxy/imageproxy/tmdb/x.jpg`, { method: 'HEAD' })).status).toBe(200)
    expect(last.method).toBe('HEAD')
  })
  it('times out a hanging upstream with 504', async () => {
    const r = await fetch(`${base}/seerr-proxy/imageproxy/hang`)
    expect(r.status).toBe(504)
  })
  it('answers 502 when the upstream is down, without naming it', async () => {
    const s = await startApp(loadConfig({ DIST_DIR: dist, SEERR_URL: 'http://127.0.0.1:1' }))
    const b = `http://127.0.0.1:${(s.address() as AddressInfo).port}`
    const r = await fetch(`${b}/seerr-proxy/imageproxy/tmdb/x.jpg`)
    expect(r.status).toBe(502)
    expect(await r.text()).not.toContain('127.0.0.1')
    s.close()
  })
  it('is a 404 JSON (not the SPA) when Seerr is not configured, and config omits the path', async () => {
    const s = await startApp(loadConfig({ DIST_DIR: dist }))
    const b = `http://127.0.0.1:${(s.address() as AddressInfo).port}`
    const r = await fetch(`${b}/seerr-proxy/imageproxy/tmdb/x.jpg`)
    expect(r.status).toBe(404)
    expect(r.headers.get('content-type')).toContain('json')
    expect(((await (await fetch(`${b}/config.json`)).json()) as { seerrProxyPath?: string }).seerrProxyPath).toBeUndefined()
    // no JELLYFIN_URL: CSP is open to any server the user types
    expect((await fetch(`${b}/`)).headers.get('content-security-policy')).toContain('connect-src \'self\' blob: data: http: https:')
    s.close()
  })
})

describe('proxy helpers', () => {
  it('resolveUpstreamPath', () => {
    expect(resolveUpstreamPath('/seerr-proxy/imageproxy/tmdb/a.jpg')).toBe('/imageproxy/tmdb/a.jpg')
    expect(resolveUpstreamPath('/seerr-proxy/avatarproxy/7')).toBe('/avatarproxy/7')
    expect(resolveUpstreamPath('/seerr-proxy/api/v1/auth/me')).toBeNull()
    expect(resolveUpstreamPath('/seerr-proxy')).toBeNull()
    expect(resolveUpstreamPath('/seerr-proxyx/imageproxy/a')).toBeNull()
  })
  it('checkedPicturePath gives the dev proxy the path production forwards, or null (review 21, S2)', () => {
    expect(checkedPicturePath('/seerr-proxy/imageproxy/tmdb/a.jpg?w=1')).toBe('/imageproxy/tmdb/a.jpg?w=1')
    // the normalized path, not the raw one
    expect(checkedPicturePath('/seerr-proxy/./avatarproxy/7')).toBe('/avatarproxy/7')
    for (const raw of ['/seerr-proxy/api/v1/auth/me', '/seerr-proxy/imageproxy/../api/v1/status', '/seerr-proxy/imageproxy/%2e%2e/api/v1/status', '//evil.example/imageproxy/x', '/seerr-proxy/login']) {
      expect(checkedPicturePath(raw), raw).toBeNull()
    }
  })
  it('buildUpstreamUrl keeps the base path and refuses to leave it', () => {
    expect(buildUpstreamUrl('http://s:5055/seerr', '/imageproxy/a', '?q=1')?.href).toBe('http://s:5055/seerr/imageproxy/a?q=1')
    expect(buildUpstreamUrl('http://s:5055', '/@evil.com/x', '')?.origin).toBe('http://s:5055')
  })
  it('rewriteLocation', () => {
    const up = new URL('http://s:5055/seerr/api/v1/x')
    expect(rewriteLocation('/seerr/login', up, 'http://s:5055/seerr')).toBe('/seerr-proxy/login')
    expect(rewriteLocation('https://other.example/x', up, 'http://s:5055/seerr')).toBe('https://other.example/x')
  })
})

describe('the page under the Content-Security-Policy', () => {
  it('has no inline script: script-src allows the app origin only, so an inline one would never run', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
    const scripts = html.match(/<script\b[^>]*>/g) ?? []
    expect(scripts.length).toBeGreaterThan(0)
    for (const tag of scripts) expect(tag).toMatch(/\ssrc=/)
    expect(html).not.toMatch(/\son[a-z]+\s*=/i)
  })
})

describe('precompressed assets (experiment)', () => {
  it('sends the Brotli copy, else the gzip one, else the file, with the immutable caching and Vary', async () => {
    const br = await fetch(`${base}/assets/pre-def456.js`, { headers: { 'accept-encoding': 'gzip, deflate, br' } })
    expect(br.headers.get('content-encoding')).toBe('br')
    expect(br.headers.get('vary')).toContain('Accept-Encoding')
    expect(br.headers.get('cache-control')).toContain('immutable')
    expect(await br.text()).toBe('console.log(2)')
    const gz = await fetch(`${base}/assets/pre-def456.js`, { headers: { 'accept-encoding': 'gzip' } })
    expect(gz.headers.get('content-encoding')).toBe('gzip')
    expect(await gz.text()).toBe('console.log(2)')
    const plain = await fetch(`${base}/assets/pre-def456.js`, { headers: { 'accept-encoding': 'identity' } })
    expect(plain.headers.get('content-encoding')).toBeNull()
    expect(await plain.text()).toBe('console.log(2)')
  })
})
