// Tests of the list of accounts left without a password with sign-up on and Request content off (security review 17, M1): the finish can mark, an administrator sees and clears, and the app is told the list exists.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { loadConfig } from './config.ts'

const JF = 'http://jellyfin-standin:8096'
const PERSON = { token: 'p'.repeat(32), Id: 'a1'.repeat(16), Name: 'Dana', HasPassword: true, admin: false }
const ADMIN = { token: 'o'.repeat(32), Id: 'b2'.repeat(16), Name: 'Owner', HasPassword: true, admin: true }

function setup() {
  vi.stubGlobal('fetch', (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const token = /Token="([^"]+)"/.exec(new Headers(init?.headers).get('authorization') ?? '')?.[1]
    const me = [PERSON, ADMIN].find((u) => u.token === token)
    if (url.origin !== JF || url.pathname !== '/Users/Me' || !me) return new Response('', { status: 401 })
    return Response.json({ Id: me.Id, Name: me.Name, HasPassword: true, Policy: { IsAdministrator: me.admin, IsDisabled: false, EnableUserPreferenceAccess: true } })
  }) as typeof fetch)
  const dist = mkdtempSync(join(tmpdir(), 'ww-nopw-dist-'))
  writeFileSync(join(dist, 'index.html'), '<!doctype html>')
  const app = createApp(
    loadConfig({
      DIST_DIR: dist,
      DATA_DIR: mkdtempSync(join(tmpdir(), 'ww-nopw-data-')),
      JELLYFIN_URL: JF,
      SIGNUP_ENABLED: '1',
      SIGNUP_SECRET: Buffer.alloc(32, 7).toString('base64'),
      SIGNUP_PUBLIC_URL: 'https://app.example',
      TRUST_PROXY: 'true',
    }),
  )
  const call = (who: { token: string }, method: string, path: string) =>
    app.request(path, { method, headers: { host: 'app.example', 'x-forwarded-for': '10.0.0.9', authorization: `MediaBrowser Token="${who.token}"`, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) }, body: method === 'POST' ? '{}' : undefined })
  return { app, call }
}

afterEach(() => vi.unstubAllGlobals())

describe('the no-password list with sign-up on and Request content off', () => {
  it('is announced, marks the person at their own word, and only an administrator sees and clears it', async () => {
    const { app, call } = setup()
    const cfg = (await (await app.request('/config.json')).json()) as Record<string, unknown>
    expect(cfg).toMatchObject({ noPasswordList: true })
    expect(cfg.seerrServer).toBeUndefined()
    expect((await call(PERSON, 'POST', '/wh-api/seerr-access/no-password')).status).toBe(204)
    expect((await call(PERSON, 'GET', '/wh-api/seerr-access/admin/no-password')).status).toBe(403)
    const list = (await (await call(ADMIN, 'GET', '/wh-api/seerr-access/admin/no-password')).json()) as Array<{ jellyfinUserId: string }>
    expect(list.map((m) => m.jellyfinUserId)).toEqual([PERSON.Id])
    expect((await call(ADMIN, 'DELETE', `/wh-api/seerr-access/admin/no-password/${PERSON.Id}`)).status).toBe(204)
    // Request content's own routes are not there
    expect((await call(PERSON, 'GET', '/wh-api/seerr-access/mine')).status).toBe(404)
  })
})
