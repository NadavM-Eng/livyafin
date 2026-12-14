import { itemQuery } from '../../api/itemQuery'
import type { BaseItemKind, CollectionType } from '@jellyfin/sdk/lib/generated-client/models'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useApi, useSession } from '../../api/session'
import { clearBackdrop } from '../../app/backdrop'
import { ErrorMessage, LoadingPage } from '../../ui'
import { useTranslate } from '../common/useTranslate'
import { useFolderItem } from './data/useFolderItem'
import { LibraryGrid } from '../common/library/LibraryGrid'
import { FullHeightPage } from '../common/library/TabbedPage'
import { folderSource, playAllPath } from '../../api/library/librarySource'
import { GENRES_FILTER_OPTIONS, STUDIOS_FILTER_OPTIONS, type GetItemsFilter } from '../../lib/library/filter'
import { sortOptionsForCollection } from '../../lib/library/sort'
import { VIEW_OPTIONS_POSTER, VIEW_OPTIONS_SQUARE } from '../../lib/library/viewOptions'

/**
 * `Destination.FilteredCollection` (DestinationContent.kt:290-306): the library grid narrowed to one genre or
 * studio, titled "{genre} {library}", saved sort/filter/view under "{libraryId}_genres" / "_studios",
 * Play/Shuffle on. Everything comes from the URL, so a reload rebuilds the same page.
 *
 * A music library's genre tile (`GenreCardGrid` click, BaseItem.kt:380-407) opens the albums of that genre: always
 * recursive, MusicAlbum only, square covers (upstream passes `usePosters = true`, which stretches them to 2:3; the web
 * keeps them square), Play / Shuffle queue the genre's songs (upstream opens the video playlist player).
 */
export default function FilteredCollectionPage() {
  const { t } = useTranslate()
  const api = useApi()
  const session = useSession()
  const navigate = useNavigate()
  const { itemId } = useParams()
  const [params] = useSearchParams()
  const parentType = params.get('type') === 'Studio' ? 'Studio' : 'Genre'
  const filterId = params.get('filter') ?? ''
  const collectionType = (params.get('collectionType') || null) as CollectionType | null
  const musicGenre = parentType === 'Genre' && collectionType === 'music'
  const recursive = musicGenre || params.get('recursive') === '1' || params.get('recursive') === 'true'
  const types = useMemo(
    () => (musicGenre ? ['MusicAlbum'] : (params.get('types')?.split(',').filter(Boolean) ?? null)) as BaseItemKind[] | null,
    [params, musicGenre],
  )
  const library = useFolderItem(itemId)
  const userId = session?.user.id ?? ''
  const filterItem = useQuery({ ...itemQuery(api, userId, filterId), enabled: !!filterId && !!session, staleTime: 5 * 60_000 })
  useEffect(() => clearBackdrop(), [])

  const pageFilter = useMemo<GetItemsFilter>(
    () => (parentType === 'Genre' ? { genres: [filterId], includeItemTypes: types } : { studios: [filterId], includeItemTypes: types }),
    [parentType, filterId, types],
  )
  const source = useMemo(
    () => (library.data ? folderSource(api, userId, library.data, recursive) : null),
    [api, userId, library.data, recursive],
  )

  const err = library.error ?? null
  if (err) {
    return (
      <FullHeightPage>
        <ErrorMessage title={t('compose_error_message_title')} detail={err instanceof Error ? err.message : String(err)} />
      </FullHeightPage>
    )
  }
  if (!library.data || !source || filterItem.isPending) {
    return (
      <FullHeightPage>
        <LoadingPage />
      </FullHeightPage>
    )
  }
  // nameOverride = listOfNotNull(genreName, parentName).joinToString(" ")
  const title = [filterItem.data?.Name, library.data.Name].filter((s) => s != null && s !== '').join(' ')
  const lib = library.data
  return (
    <FullHeightPage>
      <LibraryGrid
        key={`${parentType}:${filterId}`}
        displayId={`${lib.Id}_${parentType === 'Genre' ? 'genres' : 'studios'}`}
        isOverride
        item={lib}
        recursive={recursive}
        pageFilter={pageFilter}
        defaultViewOptions={musicGenre ? VIEW_OPTIONS_SQUARE : VIEW_OPTIONS_POSTER}
        source={source}
        sortOptions={sortOptionsForCollection(parentType === 'Studio' ? null : collectionType)}
        filterOptions={parentType === 'Genre' ? GENRES_FILTER_OPTIONS : STUDIOS_FILTER_OPTIONS}
        filterParentId={lib.Id ?? null}
        playEnabled
        useSeriesForPrimary={musicGenre}
        // the music player's code loads on the first play, so movie and series genre pages do not download it
        onPlayAll={(s, shuffle) =>
          void (musicGenre
            ? import('../music/service/musicService').then((m) => m.playLibraryGenre(lib.Id ?? '', filterId, shuffle))
            : navigate(playAllPath(lib, recursive, s, shuffle)))
        }
        title={title || null}
        showTitle
        collectionType={musicGenre ? 'music' : (lib.CollectionType ?? null)}
      />
    </FullHeightPage>
  )
}
