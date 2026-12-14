// "Your requests" rows ask for their details only near the screen: false until the observer says so, then it stays true; without an observer it is true at once.
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNearScreen } from './useNearScreen'

afterEach(() => vi.unstubAllGlobals())

describe('useNearScreen', () => {
  it('is false until the row comes within a screen, then stays true', () => {
    let seen: (entries: { isIntersecting: boolean }[]) => void = () => undefined
    const disconnect = vi.fn()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
          seen = cb
        }
        observe() {}
        disconnect = disconnect
      },
    )
    const el = document.createElement('div')
    const { result } = renderHook(() => useNearScreen(el))
    expect(result.current).toBe(false)
    act(() => seen([{ isIntersecting: false }]))
    expect(result.current).toBe(false)
    act(() => seen([{ isIntersecting: true }]))
    expect(result.current).toBe(true)
    expect(disconnect).toHaveBeenCalled()
  })

  it('counts as near at once where there is no IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    expect(renderHook(() => useNearScreen(document.createElement('div'))).result.current).toBe(true)
  })
})
