// The media-query helpers: the hook follows a change of its query, and every helper reads its fallback where there is no matchMedia.
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mediaMatches, scrollBehavior, useMediaQuery } from './media'

/** A matchMedia stub whose answers the test sets, firing `change` to the listeners of that query. */
function stubMatchMedia(initial: Record<string, boolean>) {
  const state = { ...initial }
  const listeners = new Map<string, Set<() => void>>()
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return state[query] ?? false
    },
    addEventListener: (_: string, cb: () => void) => listeners.set(query, (listeners.get(query) ?? new Set()).add(cb)),
    removeEventListener: (_: string, cb: () => void) => listeners.get(query)?.delete(cb),
  }))
  return (query: string, matches: boolean) => {
    state[query] = matches
    listeners.get(query)?.forEach((cb) => cb())
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('media helpers', () => {
  it('useMediaQuery follows a change of its query', () => {
    const set = stubMatchMedia({ '(max-width: 599px)': false })
    const { result } = renderHook(() => useMediaQuery('(max-width: 599px)'))
    expect(result.current).toBe(false)
    act(() => set('(max-width: 599px)', true))
    expect(result.current).toBe(true)
  })

  it('reads the fallback where there is no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(renderHook(() => useMediaQuery('(min-width: 900px)', true)).result.current).toBe(true)
    expect(mediaMatches('(hover: none)')).toBe(false)
    expect(scrollBehavior()).toBe('smooth')
  })

  it('scrolls instantly under reduced motion', () => {
    stubMatchMedia({ '(prefers-reduced-motion: reduce)': true })
    expect(scrollBehavior()).toBe('auto')
  })
})
