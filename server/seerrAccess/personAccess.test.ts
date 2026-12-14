// Tests the "Can request content" switch's server side: which permission bits a revoke clears and which it keeps, the states the switch shows, and a revoke against the Seerr stand-in (fresh read, the rest written back, Seerr's owner and administrators refused).
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import type { JsonStore } from '../dataStore.ts'
import type { SignupEvents } from '../signup/events.ts'
import type { AccessData } from './accessStore.ts'
import type { SeerrConnectionCheck } from './connection.ts'
import { GrantError } from './grantAccess.ts'
import { createPersonAccess, REQUEST_BITS, stateOf, withoutRequest, type JellyfinPersonCheck } from './personAccess.ts'
import { createPersonRoutes } from './personRoutes.ts'
import { createSeerrClient } from './seerrClient.ts'
import { createSeerrStandIn } from './seerrStandIn.ts'
import { listSeerrUsers } from './serverMode.ts'
import { createUserDirectory } from './userDirectory.ts'
import { PERM } from './viewerRules.ts'

const KEY = 'standInKey0000000000000000000000'
const SEERR = 'http://seerr.test'
const REQUEST_4K = 1024
const REQUEST_4K_MOVIE = 2048
const REQUEST_4K_TV = 4096
const VOTE = 64
const CREATE_ISSUES = 4194304
const AUTO_REQUEST = 8388608
const id = (n: number) => n.toString(16).padStart(32, '0')

describe('the revoke rule', () => {
  it('clears every request bit (films, shows, 4K) and keeps every other bit', () => {
    const others = PERM.AUTO_APPROVE | PERM.AUTO_APPROVE_MOVIE | PERM.REQUEST_ADVANCED | VOTE | CREATE_ISSUES | AUTO_REQUEST | PERM.MANAGE_REQUESTS
    const all = others | PERM.REQUEST | PERM.REQUEST_MOVIE | PERM.REQUEST_TV | REQUEST_4K | REQUEST_4K_MOVIE | REQUEST_4K_TV
    expect(withoutRequest(all)).toBe(others)
    expect(withoutRequest(others)).toBe(others)
    expect(withoutRequest(PERM.REQUEST_MOVIE)).toBe(0)
    expect(REQUEST_BITS & PERM.ADMIN).toBe(0)
  })

  it('shows Seerr’s owner and administrators apart, and any request bit as "can request"', () => {
    expect(stateOf(PERM.REQUEST, 1)).toBe('seerr_admin')
    expect(stateOf(PERM.ADMIN, 9)).toBe('seerr_admin')
    expect(stateOf(PERM.REQUEST_TV, 9)).toBe('can_request')
    expect(stateOf(REQUEST_4K, 9)).toBe('can_request')
    expect(stateOf(PERM.AUTO_APPROVE | VOTE, 9)).toBe('cannot_request')
  })
})

function setup(eligible: Record<string, 'shared' | 'disabled' | null> = {}) {
  const seerr = createSeerrStandIn({
    apiKey: KEY,
    users: [
      { id: 1, jellyfinUserId: id(1), displayName: 'Owner', email: 'o@example.test', permissions: PERM.ADMIN },
      { id: 2, jellyfinUserId: id(2), displayName: 'Noa', email: 'n@example.test', permissions: PERM.REQUEST | PERM.AUTO_APPROVE | VOTE },
      { id: 3, jellyfinUserId: id(3), displayName: 'Tom', email: 't@example.test', permissions: VOTE },
      { id: 4, jellyfinUserId: id(4), displayName: 'Ada', email: 'a@example.test', permissions: PERM.ADMIN | PERM.REQUEST },
      { id: 5, jellyfinUserId: id(5), displayName: 'Dup', email: 'd1@example.test', permissions: PERM.REQUEST },
      { id: 6, jellyfinUserId: id(5), displayName: 'Dup2', email: 'd2@example.test', permissions: PERM.REQUEST },
      { id: 7, jellyfinUserId: id(7), displayName: 'Shared', email: 's@example.test', permissions: PERM.REQUEST },
    ],
  })
  const fetchImpl = ((input: string | URL | Request, init?: RequestInit) => seerr.app.fetch(new Request(String(input instanceof Request ? input.url : input), init))) as typeof fetch
  const client = createSeerrClient({ baseUrl: SEERR, key: () => KEY, timeoutMs: 5_000, fetchImpl })
  const directory = createUserDirectory({ listUsers: () => listSeerrUsers(client) })
  const jellyfinPerson: JellyfinPersonCheck = async (j) => ({ name: `Person ${j.slice(-2)}`, notEligible: eligible[j] ?? null })
  return { seerr, person: createPersonAccess({ client, directory, jellyfinPerson }) }
}

const permsOf = (seerr: ReturnType<typeof createSeerrStandIn>, seerrId: number) => seerr.state.users.find((u) => u.id === seerrId)?.permissions

describe('status and revoke against Seerr', () => {
  it('reads each person fresh: can request (with auto-approve), cannot, no account, administrator', async () => {
    const { person } = setup()
    expect(await person.status(id(2), 'x')).toMatchObject({ state: 'can_request', autoApprove: 'all', seerrUserId: 2 })
    expect(await person.status(id(3), 'x')).toMatchObject({ state: 'cannot_request', seerrUserId: 3 })
    expect(await person.status(id(9), 'x')).toMatchObject({ state: 'no_account', seerrUserId: null })
    expect(await person.status(id(1), 'x')).toMatchObject({ state: 'seerr_admin' })
    expect(await person.status(id(4), 'x')).toMatchObject({ state: 'seerr_admin' })
  })

  it('shows a shared or disabled account as not eligible, even when Seerr would let it request', async () => {
    const { person } = setup({ [id(7)]: 'shared', [id(9)]: 'disabled' })
    // Seerr itself still lets user 7 request: the switch shows it, to be turned off (security review 17, S2)
    expect(await person.status(id(7), 'x')).toMatchObject({ state: 'not_eligible', notEligible: 'shared', seerrCanRequest: true })
    expect(await person.status(id(9), 'x')).toMatchObject({ state: 'not_eligible', notEligible: 'disabled' })
  })

  it('revokes only the request bits of the set read just then, and writes nothing when there is nothing to take', async () => {
    const { seerr, person } = setup()
    expect(await person.revoke(id(2))).toMatchObject({ access: { state: 'cannot_request', seerrUserId: 2 }, changed: true })
    expect(permsOf(seerr, 2)).toBe(PERM.AUTO_APPROVE | VOTE)
    const writes = () => seerr.state.calls.filter((c) => c.method === 'POST').length
    const before = writes()
    expect(await person.revoke(id(3))).toMatchObject({ access: { state: 'cannot_request' }, changed: false })
    expect(await person.revoke(id(9))).toMatchObject({ access: { state: 'no_account' }, changed: false })
    expect(writes()).toBe(before)
  })

  it('refuses Seerr’s owner, its administrators and a person linked to two Seerr accounts', async () => {
    const { seerr, person } = setup()
    await expect(person.revoke(id(1))).rejects.toMatchObject({ code: 'forbidden' })
    await expect(person.revoke(id(4))).rejects.toMatchObject({ code: 'forbidden' })
    await expect(person.revoke(id(5))).rejects.toBeInstanceOf(GrantError)
    await expect(person.revoke(id(5))).rejects.toMatchObject({ code: 'account_conflict' })
    expect(permsOf(seerr, 4)).toBe(PERM.ADMIN | PERM.REQUEST)
  })
})

describe('the person routes', () => {
  function routes() {
    const { seerr, person } = setup()
    let data: AccessData = { asks: [], noPassword: [] } as unknown as AccessData
    data.asks.push({ id: 'w1', jellyfinUserId: id(2), name: 'Noa', reason: 'no_permission', note: null, state: 'waiting', createdAt: '2026-12-10T10:00:00Z', decidedAt: null, decidedBy: null, declineReason: null, granted: null })
    const store = { read: () => data, mutate: async <R,>(fn: (d: AccessData) => R) => fn(data), version: () => 0 } as unknown as JsonStore<AccessData>
    const connection = { current: async () => ({ state: 'ok' }) } as unknown as SeerrConnectionCheck
    const events = { poke: () => undefined } as unknown as SignupEvents
    const jellyfinPerson: JellyfinPersonCheck = async () => ({ name: 'Noa', notEligible: null })
    // stands in for the admin routes: their check sets adminId only for an administrator
    const app = new Hono<{ Variables: { adminId: string } }>()
    app.use('*', async (c, next) => {
      if (c.req.header('x-test-admin')) c.set('adminId', id(99))
      await next()
    })
    app.route('/person', createPersonRoutes({ person, jellyfinPerson, store, connection, events }))
    const call = (method: string, path: string, admin: boolean) => app.request(path, { method, headers: admin ? { 'x-test-admin': '1' } : {} })
    return { seerr, call, data: () => data }
  }

  it('fails closed without an administrator set by the routes around it (security review 16, P1)', async () => {
    const { seerr, call } = routes()
    expect((await call('GET', `/person/${id(2)}`, false)).status).toBe(403)
    expect((await call('POST', `/person/${id(2)}/revoke`, false)).status).toBe(403)
    expect(permsOf(seerr, 2)).toBe(PERM.REQUEST | PERM.AUTO_APPROVE | VOTE)
  })

  it('records a revoke with who and when, and closes the person’s waiting ask with it', async () => {
    const { call, data } = routes()
    const res = await call('POST', `/person/${id(2)}/revoke`, true)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ state: 'cannot_request' })
    const asks = data().asks
    expect(asks.find((a) => a.id === 'w1')).toMatchObject({ state: 'declined', decidedBy: id(99) })
    expect(asks.find((a) => a.reason === 'revoked')).toMatchObject({ state: 'declined', decidedBy: id(99), name: 'Noa' })
    // nothing left to take: no second row
    await call('POST', `/person/${id(2)}/revoke`, true)
    expect(data().asks.filter((a) => a.reason === 'revoked')).toHaveLength(1)
    expect((await call('GET', `/person/${'z'.repeat(32)}`, true)).status).toBe(400)
  })
})
