// Grid sources and "Play all" for library folders (CollectionFolderViewModel.createPager NONE branch,
// CollectionFolderView onClickPlayAll).
import type { Api } from '@jellyfin/sdk'
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { qk } from '../queryKeys'
import { nav } from '../../app/nav'
import type { ItemDep } from '../itemCache'
import type { GridSource } from './usePagedItems'
import { filterParam } from '../../lib/library/filter'
import { gridItemsParams, itemsLetterIndex, itemsPageFetcher } from './gridRequests'
import type { GridState } from './useGridState'

export function folderSource(api: Api, userId: string, item: BaseItemDto, recursive: boolean, deps?: ItemDep[]): (s: GridState) => GridSource {
  return (s) => {
    const params = gridItemsParams(
      { parentId: item.Id ?? '', collectionType: item.CollectionType ?? null, recursive, filter: s.filter, sort: s.sort },
      userId,
    )
    return {
      key: qk('browse', 'grid', params),
      fetchPage: itemsPageFetcher(api, params),
      letterIndex: (letter, total) => itemsLetterIndex(api, params, letter, total),
      deps,
    }
  }
}

/**
 * Header Play / Shuffle: `PlaybackList(itemId = folder, startIndex 0, shuffle, recursive, sort, filter)`;
 * a photo album parent opens the slideshow instead (Shuffle behaves like Play there). The filter is passed
 * as its GetItemsFilter JSON.
 */
export function playAllPath(item: BaseItemDto, recursive: boolean, s: GridState, shuffle: boolean): string {
  const id = item.Id ?? ''
  // CollectionFolderView.kt:981-988: the album slideshow keeps the grid's sort too
  if (item.Type === 'PhotoAlbum') return slideshowPath(id, s, { index: 0, recursive: true, start: true })
  const order = s.sort.direction === 'Descending' ? 'desc' : 'asc'
  return nav.playList(id, { index: 0, shuffle, recursive, sort: s.sort.sort, order, filter: JSON.stringify(s.filter) })
}

/** The photo viewer on `parentId` in a grid's order (`Destination.Slideshow`): the grid's sort and the filters that are on. */
export function slideshowPath(parentId: string, s: GridState, o: { index: number; id?: string | null; recursive: boolean; start?: boolean }): string {
  return nav.slideshow(parentId, { ...o, filter: filterParam(s.filter), sort: s.sort.sort, order: s.sort.direction === 'Descending' ? 'desc' : undefined })
}
