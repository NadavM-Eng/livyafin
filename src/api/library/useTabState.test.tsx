// The selected tab of a tabbed page: the URL's tab first, then a remembered tab (with "remember selected tab"), then the page's fallback (a library's items), else the first tab.
// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetPrefs, setPref } from '../../stores/preferences'
import { saveRememberedTab } from '../../lib/library/displayInfo'
import { useTabState } from './useTabState'

vi.mock('../session', () => ({ useSession: () => null }))
vi.mock('../../app/backdrop', () => ({ clearBackdrop: () => {} }))

const KEYS = ['recommended', 'library', 'genres'] as const
const at = (url: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  }
const tabAt = (url: string, opts?: { fallback?: string }) => renderHook(() => useTabState('lib', KEYS, opts), { wrapper: at(url) }).result.current[0]

afterEach(() => {
  resetPrefs('all')
  localStorage.clear()
})

describe('useTabState', () => {
  it('opens on the fallback (a library on its items); without one, on the first tab', () => {
    expect(tabAt('/library/lib', { fallback: 'library' })).toBe('library')
    expect(tabAt('/library/lib')).toBe('recommended')
  })

  it('the tab in the URL and a remembered tab still come first', () => {
    expect(tabAt('/library/lib?tab=recommended', { fallback: 'library' })).toBe('recommended')
    setPref('rememberSelectedTab', true)
    saveRememberedTab('', '', 'lib', 2)
    expect(tabAt('/library/lib', { fallback: 'library' })).toBe('genres')
  })
})
