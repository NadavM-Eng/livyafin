// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAfter } from './useAfter'

afterEach(() => vi.useRealTimers())

describe('useAfter', () => {
  it('turns true after the delay, at once for 0, and never after unmounting', () => {
    vi.useFakeTimers()
    const late = renderHook(() => useAfter(300))
    expect(late.result.current).toBe(false)
    act(() => vi.advanceTimersByTime(299))
    expect(late.result.current).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(late.result.current).toBe(true)

    expect(renderHook(() => useAfter(0)).result.current).toBe(true)

    const gone = renderHook(() => useAfter(300))
    gone.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
