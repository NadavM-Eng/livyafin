// The photo library, home-video library and photo album page: the library grid with 16:9 cards, scrolled with the page.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useApi, useSession } from '../../api/session'
import { LibraryGrid } from '../common/library/LibraryGrid'
import { folderSource, playAllPath, slideshowPath } from '../../api/library/librarySource'
import { DEFAULT_FILTER_OPTIONS, type GetItemsFilter } from '../../lib/library/filter'
import { VIDEO_SORT_OPTIONS } from '../../lib/library/sort'
import { VIEW_OPTIONS_WIDE } from '../../lib/library/viewOptions'
import type { ItemDep } from '../../api/itemCache'
import { useTranslate } from '../common/useTranslate'
import { migrateDisplayInfo } from './photoStorage'

const NO_FILTER: GetItemsFilter = Object.freeze({})
/** A photo grid filtered by played or favourite marks changes with them. */
const DEPS: ItemDep[] = ['played', 'favorite', 'deleted']

/**
 * Photo and home-video libraries and photo albums (DestinationContent.kt:246-252 and 496-504 ->
 * CollectionFolderPhotoAlbum): the library grid with ViewOptionsWide, not recursive, with Play and Shuffle; a photo
 * opens the viewer at its place in the grid's sort and filter. Web: the page scrolls as a whole (`pageScroll`).
 */
export function PhotoFolderPage({ item }: { item: BaseItemDto }) {
  const { t } = useTranslate()
  const api = useApi()
  const session = useSession()
  const navigate = useNavigate()
  const id = item.Id ?? ''
  const userId = session?.user.id ?? ''
  // before the grid reads its saved state (it renders after this component)
  useState(() => session && migrateDisplayInfo(session.server.id, userId, id))
  const source = useMemo(() => folderSource(api, userId, item, false, DEPS), [api, userId, item])
  return (
    <div data-photo-folder={id}>
      <LibraryGrid
        displayId={id}
        item={item}
        recursive={false}
        pageFilter={NO_FILTER}
        defaultViewOptions={VIEW_OPTIONS_WIDE}
        source={source}
        sortOptions={VIDEO_SORT_OPTIONS}
        filterOptions={DEFAULT_FILTER_OPTIONS}
        filterParentId={id}
        playEnabled
        onPlayAll={(s, shuffle) => void navigate(playAllPath(item, false, s, shuffle))}
        title={item.Name ?? item.CollectionType ?? t('collection')}
        showTitle
        collectionType={item.CollectionType ?? null}
        // CollectionFolderPhotoAlbum.kt:59-75: a photo opens the viewer, everything else its own page
        itemHref={(it, index, s) => (it.Type === 'Photo' ? slideshowPath(id, s, { index, id: it.Id, recursive: false }) : undefined)}
        pageScroll
      />
    </div>
  )
}
