// observeResize: nothing to observe without a ResizeObserver, and the notifications of one frame make one call, in the next frame.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { observeResize } from './observeResize'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('observeResize', () => {
  it('returns a no-op cleanup where there is no ResizeObserver (jsdom)', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const onResize = vi.fn()
    const stop = observeResize({} as Element, onResize)
    expect(() => stop()).not.toThrow()
    expect(onResize).not.toHaveBeenCalled()
  })

  it('calls onResize once, in the next frame, for the notifications of one frame', () => {
    let notify = () => {}
    const disconnect = vi.fn()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          notify = cb
        }
        observe() {}
        disconnect = disconnect
      },
    )
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      frames[id - 1] = () => {}
    })
    const onResize = vi.fn()
    const stop = observeResize([{} as Element], onResize)
    notify()
    notify()
    expect(onResize).not.toHaveBeenCalled()
    for (const f of frames) f(0)
    expect(onResize).toHaveBeenCalledTimes(1)
    stop()
    expect(disconnect).toHaveBeenCalled()
  })
})
