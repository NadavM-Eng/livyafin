// A draft page's save: the draft emptied and the notice after the page's writes; on a failure the server's reason, the changes kept.
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useNotices } from '../ui/notices'
import { useDraftSave } from './useDraftSave'

describe('useDraftSave', () => {
  it('saves, empties the draft and says so; a failure keeps the changes and shows why', async () => {
    useNotices.setState({ list: [] })
    const draft = { reset: vi.fn() }
    const { result } = renderHook(() => useDraftSave(draft))
    let finish!: () => void
    let pending!: Promise<void>
    act(() => {
      pending = result.current.save(() => new Promise<void>((r) => (finish = r)), 'Saved')
    })
    expect(result.current.saving).toBe(true)
    await act(async () => {
      finish()
      await pending
    })
    expect(result.current).toMatchObject({ saving: false, error: null })
    expect(draft.reset).toHaveBeenCalledTimes(1)
    expect(useNotices.getState().list.map((n) => n.text)).toEqual(['Saved'])

    await act(() => result.current.save(async () => Promise.reject(Object.assign(new Error('x'), { response: { status: 400, data: 'Bad value' } })), 'Saved'))
    expect(result.current).toMatchObject({ saving: false, error: 'Bad value' })
    expect(draft.reset).toHaveBeenCalledTimes(1)
    expect(useNotices.getState().list).toHaveLength(1)
  })
})
