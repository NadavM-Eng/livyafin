// Tests of the Shoko safeguards (owner, d12b): which titles count as Shoko titles, which answers mean "Shoko is down", that only that answer stops an action, that no other title asks Shokofin anything, and that a locked title is refused Identify.
// @vitest-environment jsdom
import type { Api } from '@jellyfin/sdk'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IdentifyTab } from '../itemEdit/IdentifyTab'
import { askShoko, isShokoTitle, shokoDown } from './shoko'
import { useShokoGuard } from './useShokoGuard'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
const request = vi.fn()
const api = { basePath: 'http://jf.test', authorizationHeader: 'MediaBrowser Token="t"', axiosInstance: { request } } as unknown as Api
vi.mock('../../api/session', () => ({ useApi: () => api, useSession: () => null }))

afterEach(() => request.mockReset())

const refused = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } })

describe('isShokoTitle', () => {
  it('knows a Shoko title by its id or by its path, and nothing else', () => {
    expect(isShokoTitle({ ProviderIds: { 'Shoko Series': '412' } })).toBe(true)
    expect(isShokoTitle({ ProviderIds: { Shoko: '7' } })).toBe(true)
    // an Identify while Shoko was down stripped the ids; the path still tells
    expect(isShokoTitle({ ProviderIds: { Tmdb: '1' }, Path: '/config/data/Shokofin/VFS/lib/Show [Shoko Series=412]' })).toBe(true)
    expect(isShokoTitle({ ProviderIds: { Tmdb: '1', Shoko: '' }, Path: '/media/Shows/Show (2019)' })).toBe(false)
    expect(isShokoTitle({})).toBe(false)
  })
})

describe('askShoko and shokoDown', () => {
  it('asks Shokofin and calls only its 502 down', async () => {
    request.mockResolvedValueOnce({ status: 200, data: { Version: '5' } })
    const up = await askShoko(api)
    expect(request.mock.calls[0]![0]).toMatchObject({ method: 'GET', url: '/Shokofin/Host/Version', baseURL: 'http://jf.test', allowAbsoluteUrls: false })
    expect(shokoDown(up)).toBe(false)
    request.mockRejectedValueOnce(refused(502))
    expect(shokoDown(await askShoko(api))).toBe(true)
    // no plugin, a plugin error, no network: never "down"
    for (const status of [404, 500, 401]) {
      request.mockRejectedValueOnce(refused(status))
      expect(shokoDown(await askShoko(api))).toBe(false)
    }
    request.mockRejectedValueOnce(new TypeError('Network Error'))
    expect(await askShoko(api)).toEqual({ failed: 'network' })
  })

  it('gives up after its time limit without calling Shoko down', async () => {
    request.mockImplementationOnce(({ signal }: { signal: AbortSignal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('canceled')))))
    const a = await askShoko(api, 20)
    expect(a).toEqual({ failed: 'timeout' })
    expect(shokoDown(a)).toBe(false)
  })
})

describe('useShokoGuard', () => {
  it('goes ahead at once, asking nothing, for a title that is not from Shoko', async () => {
    const { result } = renderHook(() => useShokoGuard())
    const go = vi.fn()
    await act(() => result.current.guard(false, go))
    expect(go).toHaveBeenCalledOnce()
    expect(request).not.toHaveBeenCalled()
  })

  it('goes ahead when Shoko answers, is missing or does not answer in time', async () => {
    for (const answer of [() => Promise.resolve({ status: 200 }), () => Promise.reject(refused(404)), () => Promise.reject(new TypeError('Network Error'))]) {
      request.mockImplementationOnce(answer)
      const { result } = renderHook(() => useShokoGuard())
      const go = vi.fn()
      await act(() => result.current.guard(true, go))
      expect(go).toHaveBeenCalledOnce()
      expect(result.current.element).toBeNull()
    }
  })

  it('holds the action behind the warning when Shoko is down, until Continue anyway', async () => {
    request.mockRejectedValueOnce(refused(502))
    const { result } = renderHook(() => useShokoGuard())
    const go = vi.fn()
    await act(() => result.current.guard(true, go))
    expect(go).not.toHaveBeenCalled()
    render(result.current.element!)
    fireEvent.click(screen.getByText('web_shoko_down_go'))
    expect(go).toHaveBeenCalledOnce()
  })
})

describe('Identify on a locked title', () => {
  it('is refused with Jellyfin 12’s message, and no search is offered', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <IdentifyTab item={{ Id: 'm', Type: 'Movie', Name: 'M', LockData: true }} />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText('web_identify_locked')).toBeTruthy()
    expect(screen.queryByText('web_item_edit_search')).toBeNull()
  })
})
