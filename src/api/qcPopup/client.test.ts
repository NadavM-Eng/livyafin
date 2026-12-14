// Tests of the Quick Connect pop-up's HTTP client: the sign-in header goes along without cookies, answers are read through the closed shapes, and a missing route, a refusal, no answer and an abort each fail the way its callers expect.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchQcActivity, fetchQcPending, issueQrNonce, QcHttpError } from './client'

function answer(body: string, status = 200, type = 'application/json') {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(body, { status, headers: { 'content-type': type } }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('the Quick Connect pop-up client', () => {
  it('sends the page’s own sign-in without cookies and keeps only well-formed requests', async () => {
    const f = answer(JSON.stringify({ requests: [{ id: 'r1', askedAt: 1, expiresAt: 2, device: { browser: 'chrome', system: 'evil' } }, { id: 2 }], settled: [], pausedUntil: null }))
    const a = await fetchQcPending('MediaBrowser Token="t"')
    expect(a.requests).toEqual([{ id: 'r1', askedAt: 1, expiresAt: 2, device: { browser: 'chrome', system: 'other' }, home: false }])
    const [url, init] = f.mock.calls[0]!
    expect(url).toBe('/wh-api/qc/pending')
    expect(init.credentials).toBe('omit')
    expect((init.headers as Record<string, string>).Authorization).toBe('MediaBrowser Token="t"')
  })

  it('reads the owner\u2019s activity list through the closed shapes', async () => {
    answer(JSON.stringify({ entries: [
      { at: 5, what: 'dropped', why: 'paused', person: { name: 'kim', extra: 1 }, device: { browser: 'firefox', system: 'linux' }, home: true },
      { at: 4, what: 'notme', why: 'paused', person: { userId: 'u1' }, device: {} },
      { at: 3, what: 'approved', person: {} },
      { at: 2, what: 'dropped', why: '<b>', person: {}, device: {} },
    ] }))
    expect(await fetchQcActivity('MediaBrowser Token="t"')).toEqual([
      { at: 5, what: 'dropped', why: 'paused', person: { name: 'kim' }, device: { browser: 'firefox', system: 'linux' }, home: true },
      { at: 4, what: 'notme', person: { userId: 'u1' }, device: { browser: 'other', system: 'other' }, home: false },
      { at: 2, what: 'dropped', person: {}, device: { browser: 'other', system: 'other' }, home: false },
    ])
  })

  it('fails with the status its callers read: a missing route (index.html) 200, a refusal its own, no answer 0', async () => {
    answer('<!doctype html>', 200, 'text/html')
    await expect(issueQrNonce()).rejects.toSatisfy((e) => e instanceof QcHttpError && e.status === 200)
    answer(JSON.stringify({ code: 'not_found' }), 404)
    await expect(issueQrNonce()).rejects.toSatisfy((e) => e instanceof QcHttpError && e.status === 404)
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
    await expect(issueQrNonce()).rejects.toSatisfy((e) => e instanceof QcHttpError && e.status === 0)
  })

  it('lets an abort through as an abort', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => Promise.reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'))))
    const ac = new AbortController()
    ac.abort()
    await expect(issueQrNonce(ac.signal)).rejects.toSatisfy((e) => !(e instanceof QcHttpError))
  })
})
