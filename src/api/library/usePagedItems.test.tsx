// The library grid's pager: a page on its way is asked for once, so the grid does not render again and again while it loads.
// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { usePagedItems, type PageFetcher } from './usePagedItems'

describe('usePagedItems', () => {
  it('renders a bounded number of times while a later page loads', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    )
    // page 0 answers at once with 500 slots; page 1 never answers
    const fetchPage: PageFetcher = (start) =>
      start === 0 ? Promise.resolve({ items: [{ Id: 'a', Type: 'Photo' }], total: 500 }) : new Promise(() => {})
    let renders = 0
    const { result } = renderHook(
      () => {
        renders++
        const paged = usePagedItems({ key: ['test', 'grid'], fetchPage })
        // what a grid row does for a slot of page 1
        if (paged.status === 'success') paged.get(150)
        return paged
      },
      { wrapper },
    )
    await waitFor(() => expect(result.current.status).toBe('success'))
    await act(async () => {
      for (let k = 0; k < 20; k++) await Promise.resolve()
    })
    const settled = renders
    await act(async () => {
      for (let k = 0; k < 20; k++) await Promise.resolve()
    })
    expect(renders).toBe(settled)
    expect(settled).toBeLessThan(10)
  })

  it('keepPrevious: a new key shows the old first page until its own arrives', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    )
    let answer: (v: { items: { Id: string }[]; total: number }) => void = () => {}
    const fetchPage: PageFetcher = () => new Promise((r) => (answer = r))
    const { result, rerender } = renderHook(({ sort, keep }) => usePagedItems({ key: ['test', sort], fetchPage, keepPrevious: keep }), {
      wrapper,
      initialProps: { sort: 'a', keep: true },
    })
    act(() => answer({ items: [{ Id: 'old' }], total: 1 }))
    await waitFor(() => expect(result.current.get(0)?.Id).toBe('old'))
    rerender({ sort: 'b', keep: true })
    expect(result.current.status).toBe('success')
    expect(result.current.get(0)?.Id).toBe('old')
    act(() => answer({ items: [{ Id: 'new' }], total: 1 }))
    await waitFor(() => expect(result.current.get(0)?.Id).toBe('new'))
    rerender({ sort: 'c', keep: false })
    expect(result.current.status).toBe('pending')
  })
})
