// Tests the one request flow behind Request content, Discover and the Calendar: a film's request carries the person's choice, the notice offers Undo, a failure offers Try again, and a second press while one is in flight sends nothing.
// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MediaRequest } from '../../../api/seerr'
import { useRequestFlow } from './useRequestFlow'

const createRequest = vi.fn()
const deleteRequest = vi.fn()
vi.mock('../../../api/seerr', async (orig) => ({
  ...(await orig<typeof import('../../../api/seerr')>()),
  invalidateSeerr: () => Promise.resolve(),
  seerrApi: { createRequest: (b: unknown) => createRequest(b), deleteRequest: (id: number) => deleteRequest(id) },
}))
vi.mock('../../../app/toast', () => ({ toast: vi.fn() }))

const FILM = { type: 'movie' as const, id: 9001, title: 'The Harbor at Night' }

function flow() {
  const qc = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return renderHook(() => useRequestFlow(), { wrapper })
}

beforeEach(() => {
  createRequest.mockReset()
  deleteRequest.mockReset()
})

describe('useRequestFlow', () => {
  it("sends the person's choice (Discover's options step), shows the title as sent, and Undo deletes it", async () => {
    createRequest.mockResolvedValue({ id: 41, status: 1 })
    const { result } = flow()
    await act(() => result.current.requestFilm(FILM, { is4k: true, serverId: 2, profileId: 6, rootFolder: '/films' }))
    expect(createRequest).toHaveBeenCalledWith({ mediaType: 'movie', mediaId: 9001, is4k: true, serverId: 2, profileId: 6, rootFolder: '/films' })
    expect(result.current.overrides.get('movie:9001')).toMatchObject({ kind: 'sent', status: 'waiting' })
    expect(result.current.notice).toMatchObject({ kind: 'done', title: 'The Harbor at Night', requestId: 41, canUndo: true })
    await act(() => result.current.undo())
    expect(deleteRequest).toHaveBeenCalledWith(41)
    expect(result.current.notice).toBeNull()
  })

  it('a request that approved itself has no Undo (Seerr 3.5.2 deletes only a waiting one)', async () => {
    createRequest.mockResolvedValue({ id: 44, status: 2 })
    const { result } = flow()
    await act(() => result.current.requestFilm(FILM, { is4k: false }))
    expect(result.current.overrides.get('movie:9001')).toMatchObject({ kind: 'sent', status: 'approved' })
    expect(result.current.notice).toMatchObject({ kind: 'done', requestId: 44, canUndo: false })
    await act(() => result.current.undo())
    expect(deleteRequest).not.toHaveBeenCalled()
  })

  it('a failure offers Try again, which sends the same choice again', async () => {
    createRequest.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ id: 42, status: 2 })
    const { result } = flow()
    await act(() => result.current.requestFilm(FILM, { is4k: false }))
    const n = result.current.notice
    expect(n).toMatchObject({ kind: 'failed', reason: null })
    await act(async () => (n?.kind === 'failed' ? n.retry() : undefined))
    await vi.waitFor(() => expect(createRequest).toHaveBeenCalledTimes(2))
    expect(createRequest.mock.calls[1][0]).toEqual(createRequest.mock.calls[0][0])
  })

  it('a second press while the first request is in flight sends nothing', async () => {
    let answer: (v: unknown) => void = () => undefined
    createRequest.mockReturnValue(new Promise((r) => (answer = r)))
    const { result } = flow()
    let first: Promise<void> = Promise.resolve()
    act(() => {
      first = result.current.requestFilm(FILM, { is4k: false })
    })
    await act(() => result.current.requestFilm(FILM, { is4k: false }))
    expect(createRequest).toHaveBeenCalledTimes(1)
    await act(async () => {
      answer({ id: 43, status: 1 })
      await first
    })
  })

  it("holds the seasons dialog: Try again opens it on the seasons that were ticked, with the same options-step choice", () => {
    const show = { id: 9002, title: 'Harbor Lights', posterUrl: null, year: null }
    const choice = { is4k: true, profileId: 6 }
    const { result } = flow()
    act(() => result.current.openSeasons(show, { choice }))
    expect(result.current.seasons).toEqual({ target: show, preselect: [], choice })
    // the dialog reports the failure, then closes itself
    act(() => result.current.seasonsFailed(show, [1, 3], new Error('down')))
    act(() => result.current.closeSeasons())
    expect(result.current.seasons).toBeNull()
    const n = result.current.notice
    expect(n).toMatchObject({ kind: 'failed', key: 'tv:9002', title: 'Harbor Lights' })
    act(() => (n?.kind === 'failed' ? n.retry() : undefined))
    expect(result.current.seasons).toEqual({ target: show, preselect: [1, 3], choice })
    act(() => result.current.seasonsSent(show, { id: 45, status: 1 } as MediaRequest))
    expect(result.current.notice).toMatchObject({ kind: 'done', key: 'tv:9002', requestId: 45, canUndo: true })
  })
})
