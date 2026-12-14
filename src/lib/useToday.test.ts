// Unit test of useToday: the day moves on a second past midnight, and is read again at once when a hidden page is shown again.
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useToday } from './useToday'

let hidden = false
Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
const setHidden = (h: boolean) => act(() => {
  hidden = h
  document.dispatchEvent(new Event('visibilitychange'))
})

afterEach(() => {
  vi.useRealTimers()
  hidden = false
})

it('moves on past midnight, and catches up when the page is shown again', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 13, 23, 59, 0) })
  const { result } = renderHook(() => useToday())
  const first = result.current
  expect(first.getTime()).toBe(new Date(2026, 11, 13).getTime())
  act(() => void vi.advanceTimersByTime(30_000))
  expect(result.current).toBe(first)
  act(() => void vi.advanceTimersByTime(31_000))
  expect(result.current.getTime()).toBe(new Date(2026, 11, 14).getTime())

  // hidden over the next midnight: no timer runs, and showing the page reads the day at once
  setHidden(true)
  vi.setSystemTime(new Date(2026, 11, 15, 9, 0, 0))
  expect(result.current.getTime()).toBe(new Date(2026, 11, 14).getTime())
  setHidden(false)
  expect(result.current.getTime()).toBe(new Date(2026, 11, 15).getTime())
})
