// Quick Connect sign-in does not ask Jellyfin while the tab is hidden, and asks at once when it is shown again.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SavedServer } from '../stores/session'

const getQuickConnectState = vi.fn(async () => ({ data: { Authenticated: false } }))
vi.mock('@jellyfin/sdk/lib/utils/api/authentication-api', () => ({ getAuthenticationApi: () => ({ getQuickConnectState }) }))
const { waitForQuickConnect } = await import('./session')

let hidden = false
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
const tick = () => new Promise((r) => setTimeout(r, 20))
const SERVER: SavedServer = { id: 's1', url: 'http://jf.example', name: 'Home', version: null, lastUsed: 0 }

afterEach(() => {
  hidden = false
  getQuickConnectState.mockClear()
})

describe('waitForQuickConnect', () => {
  it('waits while the tab is hidden, and asks at once when it is shown', async () => {
    hidden = true
    const stop = new AbortController()
    const waiting = waitForQuickConnect(SERVER, 'secret', stop.signal).catch((e: unknown) => e)
    await tick()
    expect(getQuickConnectState).not.toHaveBeenCalled()
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await tick()
    expect(getQuickConnectState).toHaveBeenCalledTimes(1)
    stop.abort()
    expect(await waiting).toMatchObject({ kind: 'cancelled' })
  })

  it('stops waiting when cancelled while hidden', async () => {
    hidden = true
    const stop = new AbortController()
    const waiting = waitForQuickConnect(SERVER, 'secret', stop.signal).catch((e: unknown) => e)
    stop.abort()
    expect(await waiting).toMatchObject({ kind: 'cancelled' })
    expect(getQuickConnectState).not.toHaveBeenCalled()
  })
})
