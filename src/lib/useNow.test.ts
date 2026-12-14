// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNow } from './useNow'

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useNow', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'hidden')
    vi.useRealTimers()
  })

  it('moves on every interval and stops after unmount', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000)
    const { result, unmount } = renderHook(() => useNow(500))
    expect(result.current).toBe(1_000)
    act(() => void vi.advanceTimersByTime(500))
    expect(result.current).toBe(1_500)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not tick while the page is hidden, and reads the time again when it is shown', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000)
    const { result } = renderHook(() => useNow(500))
    act(() => setHidden(true))
    expect(vi.getTimerCount()).toBe(0)
    act(() => void vi.advanceTimersByTime(5_000))
    expect(result.current).toBe(1_000)
    act(() => setHidden(false))
    expect(result.current).toBe(6_000)
    expect(vi.getTimerCount()).toBe(1)
  })

  it('with a step, renders only when the rounded time changes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(60_000)
    let renders = 0
    const { result } = renderHook(() => {
      renders++
      return useNow(2_000, 60_000)
    })
    const first = renders
    act(() => void vi.advanceTimersByTime(58_000))
    expect([result.current, renders]).toEqual([60_000, first])
    act(() => void vi.advanceTimersByTime(2_000))
    expect([result.current, renders]).toEqual([120_000, first + 1])
  })
})
