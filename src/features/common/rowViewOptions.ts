// The view options of a home-style row (card height, spacing, image shape, titles) and their defaults, shared by Home, library Recommended tabs, box sets and music (W/data/model/HomeRowConfig.kt HomeRowViewOptions).
import { CARD_HEIGHT, type AspectRatioName, type ContentScale, type ViewImageType } from '../../lib/library/viewOptions'

export type HomeRowViewOptions = {
  heightDp: number
  spacing: number
  contentScale: ContentScale
  aspectRatio: AspectRatioName
  imageType: ViewImageType
  showTitles: boolean
  useSeries: boolean
  episodeContentScale: ContentScale
  episodeAspectRatio: AspectRatioName
  episodeImageType: ViewImageType
}

/** `HomeRowViewOptions()` (HomeRowConfig.kt:250-261). */
export const DEFAULT_VIEW_OPTIONS: Readonly<HomeRowViewOptions> = Object.freeze({
  heightDp: CARD_HEIGHT.poster,
  spacing: 16,
  contentScale: 'FILL',
  aspectRatio: 'TALL',
  imageType: 'PRIMARY',
  showTitles: false,
  useSeries: true,
  episodeContentScale: 'FILL',
  episodeAspectRatio: 'TALL',
  episodeImageType: 'PRIMARY',
})

export const viewOptions = (o: Partial<HomeRowViewOptions> = {}): HomeRowViewOptions => ({ ...DEFAULT_VIEW_OPTIONS, ...o })

/** `HomeRowViewOptions.genreDefault`. */
export const GENRE_VIEW_OPTIONS: Readonly<HomeRowViewOptions> = Object.freeze(viewOptions({ heightDp: CARD_HEIGHT.episode, aspectRatio: 'WIDE' }))
/** `HomeRowViewOptions.liveTvDefault`. */
export const LIVE_TV_VIEW_OPTIONS: Readonly<HomeRowViewOptions> = Object.freeze(
  viewOptions({ heightDp: CARD_HEIGHT.liveTv, aspectRatio: 'WIDE', contentScale: 'FIT' }),
)
