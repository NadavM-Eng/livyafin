// The photo viewer's list request (W/ui/slideshow/SlideshowViewModel.kt:124-144) and its address
// (Destination.Slideshow: /slideshow/:parentId). The photo grid is the library grid (PhotoFolderPage).
import type { ItemFields, ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models'
import type { LibraryApiGetItemsRequest } from '@jellyfin/sdk/lib/generated-client/api/library-api'
import { applyFilter, FILTER_VIDEO_TYPES, type FilterVideoType, type GetItemsFilter } from '../../lib/library/filter'
import { DEFAULT_SORT, VIDEO_SORT_OPTIONS, type SortAndDirection } from '../../lib/library/sort'
import { DETAIL_ITEM_FIELDS } from '../../api/itemFields'

/** `PhotoItemFields` (= DetailItemFields + Width, Height). */
export const PHOTO_FIELDS: ItemFields[] = [...DETAIL_ITEM_FIELDS, 'Width', 'Height']

/**
 * Slideshow list (SlideshowViewModel): photos (and videos when "Play videos during slideshow" is on), a single
 * sort key without the SortName tie-breaker, then the grid's filter.
 */
export function slideshowRequest(p: {
  userId: string
  parentId: string
  recursive: boolean
  sort: SortAndDirection
  filter: GetItemsFilter
  playVideos: boolean
}): LibraryApiGetItemsRequest {
  return {
    userId: p.userId,
    parentId: p.parentId,
    fields: PHOTO_FIELDS,
    recursive: p.recursive,
    sortBy: [p.sort.sort],
    sortOrder: [p.sort.direction],
    // applyTo overwrites includeItemTypes with the filter's (null) upstream too, which would let albums and
    // folders into the slideshow; the web keeps the photo/video restriction (SlideshowViewModel.kt:135-144).
    ...applyFilter(p.filter, p.playVideos ? ['Photo', 'Video'] : ['Photo']),
  }
}

/** How the photo pages spelled three video types before they used the library grid (old links and saved settings). */
const OLD_VIDEO_TYPES: Readonly<Record<string, FilterVideoType>> = { '4K': 'FOUR_K', '3D': 'THREE_D', 'Blu-Ray': 'BLU_RAY' }
const VIDEO_TYPES: ReadonlySet<string> = new Set(FILTER_VIDEO_TYPES.map((v) => v.value))

const isString = (x: unknown): x is string => typeof x === 'string'
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const listOf = <T>(x: unknown, ok: (e: unknown) => e is T): T[] | undefined => (Array.isArray(x) ? x.filter(ok) : undefined)
const boolOf = (x: unknown) => (typeof x === 'boolean' ? x : undefined)

/**
 * The photo filters of a viewer address or of saved settings, in the library grid's spelling (GetItemsFilter) or in
 * the photo pages' from before it (video types `4K`, `3D`, `Blu-Ray`). Anything else is dropped: the address is
 * read from links.
 */
export function readFilter(v: unknown): GetItemsFilter {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const o = v as Record<string, unknown>
  return {
    played: boolOf(o.played),
    favorite: boolOf(o.favorite),
    genres: listOf(o.genres, isString),
    minCommunityRating: isNumber(o.minCommunityRating) ? o.minCommunityRating : undefined,
    officialRatings: listOf(o.officialRatings, isString),
    videoTypes: listOf(o.videoTypes, isString)
      ?.map((t) => OLD_VIDEO_TYPES[t] ?? t)
      .filter((t): t is FilterVideoType => VIDEO_TYPES.has(t)),
    years: listOf(o.years, isNumber),
    decades: listOf(o.decades, isNumber),
  }
}

function parseJson(raw: string | null): unknown {
  try {
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------
// Slideshow route parameters (/slideshow/:parentId)

export interface SlideshowParams {
  parentId: string
  index: number
  /** Web: the clicked item, so the viewer opens on it even when the grid index differs from the photo index. */
  itemId: string | null
  start: boolean
  recursive: boolean
  sort: SortAndDirection
  filter: GetItemsFilter
}

const SORTS: ReadonlySet<string> = new Set([...VIDEO_SORT_OPTIONS, 'Default'])

export function parseSlideshowParams(parentId: string, q: URLSearchParams): SlideshowParams {
  const index = Number(q.get('index') ?? 0)
  const sort = q.get('sort')
  const order = q.get('order')
  const truthy = (v: string | null) => v === '1' || v === 'true'
  return {
    parentId,
    index: Number.isFinite(index) && index > 0 ? Math.floor(index) : 0,
    itemId: q.get('id') || null,
    start: truthy(q.get('start')),
    recursive: truthy(q.get('recursive')),
    sort: {
      sort: sort && SORTS.has(sort) ? (sort as ItemSortBy) : DEFAULT_SORT.sort,
      direction: order === 'desc' || order === 'Descending' ? 'Descending' : 'Ascending',
    },
    filter: readFilter(parseJson(q.get('filter'))),
  }
}

/**
 * The viewer's query with `index` / `id` set to the photo on screen, or null when it already says so. Other
 * parameters (sort, filter, start, recursive) are kept.
 */
export function withViewerPosition(q: URLSearchParams, index: number, itemId: string | null): URLSearchParams | null {
  const idx = String(index)
  if (q.get('index') === idx && (q.get('id') ?? null) === itemId) return null
  const next = new URLSearchParams(q)
  next.set('index', idx)
  if (itemId) next.set('id', itemId)
  else next.delete('id')
  return next
}
