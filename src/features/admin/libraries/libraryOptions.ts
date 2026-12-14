// One library's options worked out without React: fetchers per item type in their saved order, image limits, the provider lists, and the Save bar's names for what changed.
import type { ImageOption, ImageType, LibraryOptions, LibraryOptionsResultDto, TypeOptions } from '@jellyfin/sdk/lib/generated-client/models'
import type { TFunction } from 'i18next'
import type { ProviderItem } from '../ui/ProviderList'
import { orderedProviders } from './librariesModel'

export type LibraryTypeList = NonNullable<LibraryOptionsResultDto['TypeOptions']>
export type FetcherKind = 'Metadata' | 'Image'

/** Subtitle languages offered before "Add a language" (three-letter codes). */
export const COMMON_LANGUAGES = ['eng', 'ger', 'fre', 'spa']
export const REFRESH_DAYS = [0, 30, 60, 90]

/** The row label each changed option shows under in the Save bar. */
const CHANGE_LABELS: Partial<Record<keyof LibraryOptions, string>> = {
  Enabled: 'web_admin_library_enabled',
  PreferredMetadataLanguage: 'web_admin_library_language',
  MetadataCountryCode: 'web_admin_library_country',
  EnableRealtimeMonitor: 'web_admin_library_realtime',
  EnableAutomaticSeriesGrouping: 'web_admin_library_merge_series',
  EnableEmbeddedTitles: 'web_admin_library_embedded_titles',
  EnableEmbeddedExtrasTitles: 'web_admin_library_embedded_extras',
  EnableEmbeddedEpisodeInfos: 'web_admin_library_embedded_episodes',
  AutomaticallyAddToCollection: 'web_admin_library_add_to_collection',
  EnablePhotos: 'web_admin_library_photos',
  EnableLUFSScan: 'web_admin_library_lufs',
  SeasonZeroDisplayName: 'web_admin_library_season_zero',
  MetadataSavers: 'web_admin_library_savers',
  AutomaticRefreshIntervalDays: 'web_admin_library_refresh_interval',
  SaveLocalMetadata: 'web_admin_library_save_local',
  SaveLyricsWithMedia: 'web_admin_library_save_lyrics',
  SubtitleDownloadLanguages: 'web_admin_library_subtitle_languages',
  SubtitleFetcherOrder: 'web_admin_library_subtitle_fetchers',
  DisabledSubtitleFetchers: 'web_admin_library_subtitle_fetchers',
  RequirePerfectSubtitleMatch: 'web_admin_library_perfect_match',
  SkipSubtitlesIfAudioTrackMatches: 'web_admin_library_skip_audio',
  SkipSubtitlesIfEmbeddedSubtitlesPresent: 'web_admin_library_skip_embedded',
  AllowEmbeddedSubtitles: 'web_admin_library_embedded_subtitles',
  SaveSubtitlesWithMedia: 'web_admin_library_save_subtitles',
  EnableChapterImageExtraction: 'web_admin_library_chapters',
  ExtractChapterImagesDuringLibraryScan: 'web_admin_library_chapters_scan',
  EnableTrickplayImageExtraction: 'web_admin_library_trickplay',
  ExtractTrickplayImagesDuringLibraryScan: 'web_admin_library_trickplay_scan',
  SaveTrickplayWithMedia: 'web_admin_library_trickplay_with_media',
  MediaSegmentProviderOrder: 'web_admin_library_segments',
  DisabledMediaSegmentProviders: 'web_admin_library_segments',
}

/** The Save bar's names for the changed options ("network" for share paths, "TypeOptions" for fetchers), lower-cased at the start. */
export function libraryChangeNames(keys: Iterable<string>, t: TFunction): string[] {
  return [...keys].map((k) => {
    const key = k === 'network' ? 'web_admin_library_change_network' : k === 'TypeOptions' ? 'web_admin_library_change_metadata' : CHANGE_LABELS[k as keyof LibraryOptions]
    const text = key ? t(key) : k
    return text.charAt(0).toLocaleLowerCase() + text.slice(1)
  })
}

/** The first item type that has fetchers of `kind`, else the first type; null without types. */
export function firstTypeWith(list: LibraryTypeList, kind: FetcherKind): string | null {
  return list.find((x) => ((kind === 'Metadata' ? x.MetadataFetchers : x.ImageFetchers)?.length ?? 0) > 0)?.Type ?? list[0]?.Type ?? null
}

/** The saved options of one item type (an empty set for a type never saved). */
export const typeOptionsOf = (o: LibraryOptions, tp: string | null): TypeOptions => (o.TypeOptions ?? []).find((x) => x.Type === tp) ?? { Type: tp }

/** The library's `TypeOptions` with `patch` applied to item type `tp`. */
export function withTypeOptions(o: LibraryOptions, tp: string, patch: Partial<TypeOptions>): TypeOptions[] {
  const list = [...(o.TypeOptions ?? [])]
  const i = list.findIndex((x) => x.Type === tp)
  const next = { ...(i >= 0 ? list[i] : { Type: tp }), ...patch }
  if (i >= 0) list[i] = next
  else list.push(next)
  return list
}

/** The fetchers of one item type in their saved order, each on or off. */
export function fetcherItems(o: LibraryOptions, list: LibraryTypeList, tp: string | null, kind: FetcherKind): ProviderItem[] {
  const avail = list.find((x) => x.Type === tp)
  const names = ((kind === 'Metadata' ? avail?.MetadataFetchers : avail?.ImageFetchers) ?? []).map((f) => f.Name ?? '').filter(Boolean)
  const saved = (o.TypeOptions ?? []).find((x) => x.Type === tp)
  const enabled = kind === 'Metadata' ? saved?.MetadataFetchers : saved?.ImageFetchers
  const order = kind === 'Metadata' ? saved?.MetadataFetcherOrder : saved?.ImageFetcherOrder
  // no saved choice for this item type: the server uses the fetchers that are on by default
  const defaults = ((kind === 'Metadata' ? avail?.MetadataFetchers : avail?.ImageFetchers) ?? []).filter((f) => f.DefaultEnabled).map((f) => f.Name ?? '')
  return orderedProviders(names, order, (n) => (enabled ?? defaults).includes(n))
}

/** What saving a reordered fetcher list changes on the item type. */
export const fetchersPatch = (kind: FetcherKind, items: ProviderItem[]): Partial<TypeOptions> =>
  kind === 'Metadata' ? { MetadataFetchers: items.filter((x) => x.on).map((x) => x.name), MetadataFetcherOrder: items.map((x) => x.name) } : { ImageFetchers: items.filter((x) => x.on).map((x) => x.name), ImageFetcherOrder: items.map((x) => x.name) }

/** The saved limits of one picture kind, else the server's defaults for the item type. */
export const imageOption = (o: LibraryOptions, list: LibraryTypeList, tp: string | null, img: ImageType): ImageOption | undefined =>
  typeOptionsOf(o, tp).ImageOptions?.find((x) => x.Type === img) ?? list.find((x) => x.Type === tp)?.DefaultImageOptions?.find((x) => x.Type === img)

/** The item type's picture limits with `patch` applied to one picture kind. */
export function imageOptionsPatch(o: LibraryOptions, list: LibraryTypeList, tp: string, img: ImageType, patch: Partial<ImageOption>): Partial<TypeOptions> {
  const current = typeOptionsOf(o, tp).ImageOptions ?? list.find((x) => x.Type === tp)?.DefaultImageOptions ?? []
  const has = current.some((x) => x.Type === img)
  return { ImageOptions: has ? current.map((x) => (x.Type === img ? { ...x, ...patch } : x)) : [...current, { Type: img, Limit: 0, MinWidth: 0, ...patch }] }
}

export const supportsImage = (list: LibraryTypeList, tp: string | null, img: ImageType) => (list.find((x) => x.Type === tp)?.SupportedImageTypes ?? []).includes(img)

/** A plain provider list (subtitle fetchers, media segment providers) in its saved order, the disabled ones off. */
export const listProviders = (avail: readonly { Name?: string | null }[] | null | undefined, order: string[] | null | undefined, disabled: string[] | null | undefined) =>
  orderedProviders(
    (avail ?? []).map((x) => x.Name ?? '').filter(Boolean),
    order,
    (n) => !(disabled ?? []).includes(n),
  )

/** The move buttons' accessible names of a provider list. */
export const moveLabels = (t: TFunction) => ({ upLabel: (n: string) => t('web_admin_library_move_up', { p1: n }), downLabel: (n: string) => t('web_admin_library_move_down', { p1: n }) })
