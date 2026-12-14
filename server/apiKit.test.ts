// The router kit: guards before any route, cache rules, refusals with Retry-After, and the sign-in and administrator refusals in each router's own words.
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import type { AdminCheckResult } from './adminCheck.ts'
import { adminGate, jsonApi, refuseSignedIn } from './apiKit.ts'
import type { SignedIn } from './signedIn.ts'
import { createRateLimiter } from './signup/rateLimit.ts'

const cfg = { trustProxy: false }
const ORIGIN = 'http://app.example'
const post = (body: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/x`, { method: 'POST', body, headers: { origin: ORIGIN, host: 'app.example', 'content-type': 'application/json', ...headers } })

function router(cache: 'no-store' | 'private', errors?: Parameters<typeof jsonApi>[1]['errors']) {
  const app = new Hono()
  const kit = jsonApi(app, { cfg, bodyMax: 16, tooLarge: { code: 'too_large', message: 'Request too large' }, cache, errors })
  app.post('/x', (c) => kit.answer(c, 200, { ok: true }))
  app.get('/plain', (c) => c.body(null, 204))
  app.get('/boom', () => {
    throw new Error('boom')
  })
  app.get('/slow', (c) => kit.refuse(c, 429, 'rate_limited', 'Too many requests', 7))
  return app
}

describe('jsonApi', () => {
  it('refuses a cross-site write and a body over the limit before any route runs, in the router’s words', async () => {
    const app = router('no-store')
    expect((await app.request(post('{}', { origin: 'https://evil.example' }))).status).toBe(403)
    const big = await app.request(post(JSON.stringify({ pad: 'x'.repeat(64) })))
    expect(big.status).toBe(413)
    expect(await big.json()).toEqual({ code: 'too_large', message: 'Request too large' })
    expect(big.headers.get('cache-control')).toBe('no-store')
    expect((await app.request(post('{}'))).status).toBe(200)
  })

  it('puts the cache rule on every answer, also one that does not go through answer()', async () => {
    const open = router('no-store')
    expect((await open.request(`${ORIGIN}/plain`)).headers.get('cache-control')).toBe('no-store')
    const mine = router('private')
    for (const r of [await mine.request(post('{}')), await mine.request(`${ORIGIN}/plain`)]) {
      expect(r.headers.get('cache-control')).toBe('private, no-store')
      expect(r.headers.get('vary')).toBe('Authorization')
    }
  })

  it('refuse sends { code, message } and Retry-After', async () => {
    const r = await router('no-store').request(`${ORIGIN}/slow`)
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBe('7')
    expect(await r.json()).toEqual({ code: 'rate_limited', message: 'Too many requests' })
  })

  it('answers an uncaught error 500 internal, or the router’s own answer for its own error type', async () => {
    const plain = await router('no-store', { log: 'test' }).request(`${ORIGIN}/boom`)
    expect(plain.status).toBe(500)
    expect(await plain.json()).toEqual({ code: 'internal', message: 'Something went wrong' })
    const known = await router('no-store', { log: 'test', known: (e, c) => (e.message === 'boom' ? c.json({ code: 'mine' }, 409) : undefined) }).request(`${ORIGIN}/boom`)
    expect(known.status).toBe(409)
  })
})

describe('refuseSignedIn', () => {
  const words = { rate_limited: 'Too many requests', unauthorized: 'Sign in again', forbidden: 'Sign in again', unavailable: 'Jellyfin did not answer' }
  const run = async (w: Extract<SignedIn, { ok: false }>, unavailableCode?: string) => {
    const app = new Hono()
    const { refuse } = jsonApi(app, { cfg, bodyMax: 16, tooLarge: { code: 'invalid', message: 'Too large' }, cache: 'private' })
    app.get('/', (c) => refuseSignedIn(c, w, refuse, words, unavailableCode))
    const r = await app.request(`${ORIGIN}/`)
    return { status: r.status, retry: r.headers.get('retry-after'), body: await r.json() }
  }

  it('keeps the status, Retry-After and reason; a 503 carries the router’s code', async () => {
    expect(await run({ ok: false, status: 429, reason: 'rate_limited', retryAfterS: 30 })).toEqual({ status: 429, retry: '30', body: { code: 'rate_limited', message: 'Too many requests' } })
    expect(await run({ ok: false, status: 401, reason: 'unauthorized' })).toEqual({ status: 401, retry: null, body: { code: 'unauthorized', message: 'Sign in again' } })
    expect(await run({ ok: false, status: 503, reason: 'unavailable' })).toEqual({ status: 503, retry: null, body: { code: 'unavailable', message: 'Jellyfin did not answer' } })
    expect((await run({ ok: false, status: 503, reason: 'unavailable' }, 'unknown')).body.code).toBe('unknown')
  })
})

describe('adminGate', () => {
  type AdminEnv = { Variables: { admin: string } }
  const gated = (result: AdminCheckResult, limit?: number) => {
    const app = new Hono<AdminEnv>()
    const { refuse } = jsonApi(app, { cfg, bodyMax: 16, tooLarge: { code: 'invalid', message: 'Too large' }, cache: 'no-store' })
    app.use(
      '/admin/*',
      adminGate<AdminEnv>({
        checkAdmin: async () => result,
        refuse,
        unavailable: { code: 'unknown', message: 'Jellyfin did not answer' },
        denied: 'Administrators only',
        limit: limit ? { limiter: createRateLimiter([{ limit, windowMs: 60_000 }]), message: 'Too many requests: try again later' } : undefined,
        onAdmin: (c, id) => c.set('admin', id),
      }),
    )
    app.get('/admin/who', (c) => c.json({ admin: c.get('admin') }))
    return (path = '/admin/who') => app.request(`${ORIGIN}${path}`)
  }

  it('lets an administrator through with their id', async () => {
    const r = await gated({ ok: true, userId: 'a1' })()
    expect(await r.json()).toEqual({ admin: 'a1' })
  })

  it('refuses 401, 403 and 503 in the router’s words', async () => {
    const no = await gated({ ok: false, reason: 'unauthorized' })()
    expect([no.status, await no.json()]).toEqual([401, { code: 'unauthorized', message: 'Administrators only' }])
    const not = await gated({ ok: false, reason: 'forbidden' })()
    expect([not.status, await not.json()]).toEqual([403, { code: 'forbidden', message: 'Administrators only' }])
    const down = await gated({ ok: false, reason: 'unavailable' })()
    expect([down.status, await down.json()]).toEqual([503, { code: 'unknown', message: 'Jellyfin did not answer' }])
  })

  it('counts the per-administrator limit only after the check', async () => {
    const ask = gated({ ok: true, userId: 'a1' }, 2)
    expect((await ask()).status).toBe(200)
    expect((await ask()).status).toBe(200)
    const over = await ask()
    expect(over.status).toBe(429)
    expect(Number(over.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(await over.json()).toEqual({ code: 'rate_limited', message: 'Too many requests: try again later' })
  })
})
