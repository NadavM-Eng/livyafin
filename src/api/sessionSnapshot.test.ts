// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearSnapshot, installSnapshotSaving, loadSnapshot, restoreSnapshot, saveSnapshot } from './sessionSnapshot'
import { useSessionStore } from '../stores/session'

const S = 's1'
const U = 'u1'

afterEach(() => {
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('session snapshot', () => {
  it("keeps only this user's first-screen answers, and a restore shows them marked stale", () => {
    const qc = new QueryClient()
    qc.setQueryData([S, U, 'userViews'], [{ Id: 'v1' }])
    qc.setQueryData([S, U, 'home', 'row', 'latest'], { items: [1, 2] })
    qc.setQueryData([S, U, 'item', 'x'], { Id: 'x' })
    qc.setQueryData([S, U, 'home', 'more', 'latest'], { items: [3] })
    qc.setQueryData([S, 'other', 'userViews'], [{ Id: 'v2' }])
    saveSnapshot(qc, S, U, { Id: U, Name: 'tester' })

    const snap = loadSnapshot(S, U)!
    expect(snap.userDto.Name).toBe('tester')
    expect(snap.queries.queries.map((q) => q.queryKey)).toEqual([
      [S, U, 'userViews'],
      [S, U, 'home', 'row', 'latest'],
    ])

    const next = new QueryClient()
    restoreSnapshot(next, snap, S, U)
    expect(next.getQueryData([S, U, 'userViews'])).toEqual([{ Id: 'v1' }])
    expect(next.getQueryState([S, U, 'home', 'row', 'latest'])?.isInvalidated).toBe(true)
    expect(next.getQueryData([S, U, 'item', 'x'])).toBeUndefined()
  })

  it('is not used after a week, and can be cleared', () => {
    const qc = new QueryClient()
    qc.setQueryData([S, U, 'libraries'], [])
    saveSnapshot(qc, S, U, { Id: U })
    expect(loadSnapshot(S, U)).not.toBeNull()
    const key = Object.keys(localStorage).find((k) => k.startsWith('wholphin.snapshot.v1.'))!
    const old = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...old, savedAt: Date.now() - 8 * 24 * 60 * 60_000 }))
    expect(loadSnapshot(S, U)).toBeNull()
    clearSnapshot(S, U)
    expect(localStorage.getItem(key)).toBeNull()
  })

  it("is deleted as soon as the user's token is gone (sign-out, expiry)", () => {
    const qc = new QueryClient()
    installSnapshotSaving(qc)
    useSessionStore.setState({
      users: { [`${S}:${U}`]: { id: U, serverId: S, name: 't', accessToken: 'tok', primaryImageTag: null, pin: null, requireLogin: false, lastUsed: 0 } },
    })
    qc.setQueryData([S, U, 'libraries'], [])
    saveSnapshot(qc, S, U, { Id: U })
    expect(loadSnapshot(S, U)).not.toBeNull()
    useSessionStore.setState((s) => ({ users: { [`${S}:${U}`]: { ...s.users[`${S}:${U}`], accessToken: null } } }))
    expect(loadSnapshot(S, U)).toBeNull()
  })

  it('is written only after the first-screen data changed, not every 30 s of an idle tab', async () => {
    vi.useFakeTimers()
    // a module of its own: the saving above is installed once per module
    vi.resetModules()
    const snapshot = await import('./sessionSnapshot')
    const { useSessionStore: store } = await import('../stores/session')
    store.setState({
      users: { [`${S}:${U}`]: { id: U, serverId: S, name: 't', accessToken: 'tok', primaryImageTag: null, pin: null, requireLogin: false, lastUsed: 0 } },
      current: { server: { id: S }, user: { id: U }, userDto: { Id: U } } as never,
    })
    const qc = new QueryClient()
    snapshot.installSnapshotSaving(qc)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const writes = () => setItem.mock.calls.filter(([k]) => k.startsWith('wholphin.snapshot.v1.')).length
    qc.setQueryData([S, U, 'libraries'], [])
    vi.advanceTimersByTime(30_000)
    expect(writes()).toBe(1)
    vi.advanceTimersByTime(120_000)
    expect(writes()).toBe(1)
    // not first-screen data
    qc.setQueryData([S, U, 'item', 'x'], { Id: 'x' })
    vi.advanceTimersByTime(30_000)
    expect(writes()).toBe(1)
    qc.setQueryData([S, U, 'libraries'], [{ Id: 'l' }])
    vi.advanceTimersByTime(30_000)
    expect(writes()).toBe(2)
  })
})
