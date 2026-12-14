// holdScreenOn: one screen wake lock for every holder; a late-resolving request is released, quick calls make one request.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.resetModules()
  vi.unstubAllGlobals()
})

function mockWakeLock() {
  const created: { released: boolean; release: () => Promise<void>; addEventListener: () => void }[] = []
  const resolvers: (() => void)[] = []
  const request = vi.fn(
    () =>
      new Promise((resolve) => {
        const s = {
          released: false,
          release: () => {
            s.released = true
            return Promise.resolve()
          },
          addEventListener: () => undefined,
        }
        created.push(s)
        resolvers.push(() => resolve(s))
      }),
  )
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
  return { created, resolvers, request }
}

const settle = () => new Promise((r) => setTimeout(r, 0))

describe('holdScreenOn', () => {
  it('releases a lock that resolves after the player let go', async () => {
    const m = mockWakeLock()
    const { holdScreenOn } = await import('./screenWakeLock')
    holdScreenOn('player', true)
    holdScreenOn('player', false)
    m.resolvers[0]()
    await settle()
    expect(m.created.map((s) => s.released)).toEqual([true])
  })

  it('two quick holds request one lock, released when the player lets go', async () => {
    const m = mockWakeLock()
    const { holdScreenOn } = await import('./screenWakeLock')
    holdScreenOn('player', true)
    holdScreenOn('player', true)
    m.resolvers.forEach((r) => r())
    await settle()
    holdScreenOn('player', false)
    expect(m.request).toHaveBeenCalledTimes(1)
    expect(m.created.map((s) => s.released)).toEqual([true])
  })

  it('keeps the lock while the screensaver still holds it after the player lets go', async () => {
    const m = mockWakeLock()
    const { holdScreenOn } = await import('./screenWakeLock')
    holdScreenOn('player', true)
    holdScreenOn('screensaver', true)
    m.resolvers.forEach((r) => r())
    await settle()
    holdScreenOn('player', false)
    expect(m.created.map((s) => s.released)).toEqual([false])
    holdScreenOn('screensaver', false)
    expect(m.created.map((s) => s.released)).toEqual([true])
  })
})
