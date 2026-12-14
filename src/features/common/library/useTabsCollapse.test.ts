// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useTabsCollapse } from './useTabsCollapse'

describe('useTabsCollapse', () => {
  it('hides the tabs for the scrolled tab only; a new tab starts with them shown', () => {
    const { result, rerender } = renderHook(({ tab }) => useTabsCollapse(tab), { initialProps: { tab: 'a' as string | null } })
    expect(result.current.showTabs).toBe(true)
    act(() => result.current.onScrolled(true))
    expect(result.current.showTabs).toBe(false)
    const oldTab = result.current.onScrolled
    rerender({ tab: 'b' })
    expect(result.current.showTabs).toBe(true)
    // the old tab's grid unmounts and reports "not scrolled"
    act(() => oldTab(false))
    act(() => result.current.onScrolled(true))
    expect(result.current.showTabs).toBe(false)
    rerender({ tab: null })
    expect(result.current.showTabs).toBe(true)
  })
})
