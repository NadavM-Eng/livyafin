// Tests of the dev stack's sign-up half over our real routes: the made-up requests sealed as the server stores them, the fixture administrator in the signed-in one's place, stand-in administrators, and a request put in that the open admin list hears at once.
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { FIXTURE_TICKETS } from '../../src/api/signup/fixtures.ts'
import { createSignupStack } from './signup.ts'

const ADMIN = 'a'.repeat(32)
const dataDir = mkdtempSync(join(tmpdir(), 'ww-dev-stack-test-'))
afterEach(() => rmSync(dataDir, { recursive: true, force: true }))

const stack = () =>
  createSignupStack({
    cfg: { trustProxy: false, signup: { secret: randomBytes(32), publicUrl: 'https://app.example', jellyfinInternalUrl: 'http://jellyfin.invalid' } },
    dataDir,
    // no Jellyfin here: only the stand-in administrators get in
    checkAdmin: async () => ({ ok: false, reason: 'unauthorized' }),
    log: () => {},
  })

type Stack = ReturnType<typeof stack>
const call = async (s: Stack, path: string, o: { body?: unknown; auth?: string } = {}) => {
  const res = await s.routes().request(path, {
    method: o.body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(o.auth ? { authorization: o.auth } : {}) },
    body: o.body ? JSON.stringify(o.body) : undefined,
  })
  return { status: res.status, json: (await res.json()) as { state?: string; code?: string; id?: string; decidedBy?: string }[] & Record<string, unknown> }
}

describe('the dev stack: sign-up', () => {
  it('stores the made-up requests as the server does: their tickets open the person pages, and nothing is readable on disk', async () => {
    const s = stack()
    await s.reset({ fixtures: true, adminId: ADMIN })
    expect((await call(s, '/status', { body: { ticket: FIXTURE_TICKETS.pending } })).json.state).toBe('pending')
    expect((await call(s, '/claim', { body: { ticket: FIXTURE_TICKETS.approved } })).json).toMatchObject({ username: 'Maria K', oneTimePassword: 'fx-one-time-approved-0001' })
    const disk = readFileSync(join(dataDir, 'signup.json'), 'utf8')
    for (const secret of ['maria@example.com', 'fx-one-time-approved-0001', FIXTURE_TICKETS.approved]) expect(disk).not.toContain(secret)
  })

  it('puts the signed-in administrator in the fixture one’s place; a stand-in token gets in, any other is refused', async () => {
    const s = stack()
    await s.reset({ fixtures: true, adminId: ADMIN })
    const auth = s.adminAuthorization(ADMIN)
    const rows = (await call(s, '/admin/requests', { auth })).json
    expect(rows.find((r) => r.id === 'fx-approved')?.decidedBy).toBe(ADMIN)
    // the other administrator's lease still holds
    expect((await call(s, '/admin/requests/fx-approving-other/begin', { auth, body: { username: 'Noa' } })).json.code).toBe('lease_taken')
    expect((await call(s, '/admin/requests', { auth: `MediaBrowser Token="${'z'.repeat(32)}"` })).status).toBe(401)
  })

  it('puts a request in with a ticket, and the open admin list hears it at once', async () => {
    const s = stack()
    await s.reset()
    const events = await s.routes().request('/admin/events', { headers: { authorization: s.adminAuthorization(ADMIN) } })
    const reader = events.body!.getReader()
    let text = ''
    const heard = async (n: number) => {
      const end = Date.now() + 3000
      while ((text.match(/event: changed/g) ?? []).length < n && Date.now() < end) text += new TextDecoder().decode((await reader.read()).value)
      return (text.match(/event: changed/g) ?? []).length >= n
    }
    expect(await heard(1)).toBe(true)
    const { ticket } = await s.add({ kind: 'reset', username: 'Gil', note: 'Invented', deviceId: 'd1', deviceName: 'Edge' })
    expect(await heard(2)).toBe(true)
    await reader.cancel()
    expect((await call(s, '/status', { body: { ticket } })).json).toMatchObject({ kind: 'reset', state: 'pending' })
  })
})
