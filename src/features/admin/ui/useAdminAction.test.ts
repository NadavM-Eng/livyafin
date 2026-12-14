// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useNotices } from './notices'
import { useAdminAction } from './useAdminAction'

describe('useAdminAction', () => {
  it('is busy while the work runs, says the caller\'s words on failure and refreshes either way', async () => {
    useNotices.setState({ list: [] })
    const after = vi.fn()
    const { result } = renderHook(() => useAdminAction((e) => `failed: ${(e as Error).message}`, after))
    let finish!: () => void
    let pending!: Promise<void>
    act(() => {
      pending = result.current.run(() => new Promise<void>((r) => (finish = r)))
    })
    expect(result.current.busy).toBe(true)
    await act(async () => {
      finish()
      await pending
    })
    expect(result.current.busy).toBe(false)
    expect(after).toHaveBeenCalledTimes(1)

    await act(() => result.current.run(async () => Promise.reject(new Error('nope'))))
    expect(useNotices.getState().list.map((n) => [n.kind, n.text])).toEqual([['error', 'failed: nope']])
    expect(after).toHaveBeenCalledTimes(2)
  })

  it('names the row it runs for, and starts nothing else while it runs (security review 24, row 15)', async () => {
    useNotices.setState({ list: [] })
    const second = vi.fn(async () => undefined)
    const { result } = renderHook(() => useAdminAction<{ name: string }>((e, row) => `${row.name}: ${(e as Error).message}`))
    let fail!: (e: Error) => void
    let pending!: Promise<void>
    act(() => {
      pending = result.current.run(() => new Promise<void>((_, reject) => (fail = reject)), { name: 'Dana' })
    })
    expect(result.current.busyKey).toEqual({ name: 'Dana' })
    await act(() => result.current.run(second, { name: 'Lee' }))
    expect(second).not.toHaveBeenCalled()
    expect(result.current.busyKey).toEqual({ name: 'Dana' })
    await act(async () => {
      fail(new Error('refused'))
      await pending
    })
    expect(result.current.busyKey).toBeUndefined()
    expect(useNotices.getState().list.map((n) => n.text)).toEqual(['Dana: refused'])
  })
})
