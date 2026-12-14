// Entry points of the music pages from the generic routes (DestinationContent.kt): the item route dispatches
// MUSIC_ALBUM / MUSIC_ARTIST / AUDIO items (a playlist, audio or not, is the detail feature's PlaylistDetails) and the
// library route dispatches music libraries. `musicPageFor` is the pure dispatch the item/library pages call once they
// have the item; a music genre is a branch of browse's FilteredCollectionPage.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { lazy, type ReactElement } from 'react'

// Loaded when a music item opens, so movie and library pages do not download them. There is no Suspense boundary on
// purpose: React keeps the caller's loading page on screen until the code arrives, where a boundary's fallback would
// hold the page back for React's 300 ms fallback throttle.
const AlbumPage = lazy(() => import('./AlbumPage').then((m) => ({ default: m.AlbumPage })))
const ArtistPage = lazy(() => import('./ArtistPage').then((m) => ({ default: m.ArtistPage })))
const MusicLibraryPage = lazy(() => import('./MusicLibraryPage').then((m) => ({ default: m.MusicLibraryPage })))
const SongPage = lazy(() => import('./SongPage').then((m) => ({ default: m.SongPage })))

/** The music page for `item`, or null when the item is not a music kind. */
export function musicPageFor(item: BaseItemDto, opts: { songId?: string | null } = {}): ReactElement | null {
  const id = item.Id
  if (!id) return null
  switch (item.Type) {
    case 'MusicAlbum':
      return <AlbumPage key={id} itemId={id} initialSongId={opts.songId} />
    case 'MusicArtist':
      return <ArtistPage key={id} itemId={id} />
    case 'Audio':
      // BaseItem.destination(): a song with an album opens the album page focused on it
      return item.AlbumId ? <AlbumPage key={item.AlbumId} itemId={item.AlbumId} initialSongId={id} /> : <SongPage key={id} itemId={id} />
    case 'CollectionFolder':
    case 'UserView':
      return item.CollectionType === 'music' ? <MusicLibraryPage key={id} library={item} /> : null
    default:
      return null
  }
}
