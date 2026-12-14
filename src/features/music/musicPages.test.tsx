// Test that the album, artist and song pages wire the shared button row: instant mix opens Now Playing, the heart sets the favourite.
// @vitest-environment jsdom
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AlbumPage } from './AlbumPage'
import { ArtistPage } from './ArtistPage'
import { SongPage } from './SongPage'

vi.stubGlobal('matchMedia', () => ({ matches: false }))
const setFavorite = vi.fn(() => Promise.resolve())
const startInstantMix = vi.fn((_id: string) => Promise.resolve())
let item: BaseItemDto = {}
const q = (data: unknown) => ({ data, isError: false, isPending: false, isSuccess: true })

vi.mock('../../api/session', () => ({ useSession: () => ({ userDto: {}, user: { id: 'u' }, server: { id: 's' } }) }))
vi.mock('../../app/backdrop', () => ({ submitBackdrop: vi.fn() }))
vi.mock('../common/useItemActions', () => ({
  canDeleteItem: () => false,
  useItemActions: () => ({ setFavorite, deleteItem: vi.fn() }),
}))
vi.mock('../common/imageResolver', () => ({ useImageResolver: () => () => null }))
vi.mock('../common/useTranslate', () => ({ useTranslate: () => ({ t: (k: string) => k, locale: 'en' }) }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('./components/MusicHeader', () => ({ MusicHeader: () => null }))
vi.mock('./components/MusicCardRow', () => ({ MusicCardRow: () => null }))
vi.mock('./menu/useMusicContextMenu', () => ({ useMusicContextMenu: () => ({ open: vi.fn(), cardActions: () => ({}), element: null }) }))
vi.mock('./service/musicService', () => ({
  startInstantMix: (id: string) => startInstantMix(id),
  playItem: vi.fn(),
  setQueue: vi.fn(),
  setQueueFromSource: vi.fn(),
}))
vi.mock('../common/specialFeatures', () => ({ useSpecialFeatures: () => q([]) }))
vi.mock('./data/musicQueries', () => ({
  useMusicItem: () => q(item),
  useAlbumSongs: () => q([]),
  useSimilar: () => q([]),
  useMusicVideos: () => q([]),
  useAlbumBackdropItem: () => q(null),
  usePopularSongs: () => q([]),
  useArtistAlbums: () => q([]),
}))

const pages = [
  ['album', 'MusicAlbum', <AlbumPage key="a" itemId="x" />],
  ['artist', 'MusicArtist', <ArtistPage key="r" itemId="x" />],
  ['song', 'Audio', <SongPage key="s" itemId="x" />],
] as const

describe.each(pages)('%s page buttons', (_name, type, page) => {
  const show = () => {
    item = { Id: 'x', Name: 'N', Type: type, UserData: { IsFavorite: false } as BaseItemDto['UserData'] }
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={page} />
          <Route path="/now-playing" element={<p>now playing</p>} />
        </Routes>
      </MemoryRouter>,
    )
  }
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it('instant mix starts the mix and opens Now Playing 250 ms later', () => {
    vi.useFakeTimers()
    show()
    fireEvent.click(screen.getByText('instant_mix'))
    expect(startInstantMix).toHaveBeenCalledWith('x')
    expect(screen.queryByText('now playing')).toBeNull()
    act(() => vi.advanceTimersByTime(250))
    expect(screen.getByText('now playing')).toBeTruthy()
  })

  it('the heart turns the favourite on', () => {
    show()
    fireEvent.click(screen.getByText('add_favorite'))
    expect(setFavorite).toHaveBeenCalledWith(item, true)
  })
})
