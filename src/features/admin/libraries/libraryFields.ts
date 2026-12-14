// A library's plain options as field lists (General, Metadata, Subtitles, Extraction panels), stored under `options` in the library page's draft; which switches show depends on the library's content type. The panels keep the type pickers, provider lists, savers, refresh interval and subtitle languages.
import type { EmbeddedSubtitleOptions, LibraryOptions } from '@jellyfin/sdk/lib/generated-client/models'
import type { SelectOption } from '../../../ui/web/Select'
import type { DraftEdits } from '../api/useDraft'
import type { Field } from '../ui/fieldList'

/** The part of the library page's draft the option panels edit. */
export type OptionsDraft = DraftEdits<{ options: LibraryOptions }>

const sw = (k: keyof LibraryOptions, label: string, indent?: true): Field => ({ path: ['options', k], kind: 'switch', label, indent })
const EMBEDDED: readonly EmbeddedSubtitleOptions[] = ['AllowAll', 'AllowText', 'AllowImage', 'AllowNone']

/** After the content type and name rows; `languages` and `countries` start with "Server default" (''), which saves null. */
export function generalFields(type: string | null, languages: readonly SelectOption[], countries: readonly SelectOption[]): Field[] {
  const isShows = type === 'tvshows'
  const isMusic = type === 'music'
  const isBooks = type === 'books'
  const fields: (Field | false)[] = [
    sw('Enabled', 'web_admin_library_enabled'),
    { path: ['options', 'PreferredMetadataLanguage'], kind: 'select', label: 'web_admin_library_language', choices: languages, fallback: '', width: 260, emptyIsNull: true },
    { path: ['options', 'MetadataCountryCode'], kind: 'select', label: 'web_admin_library_country', choices: countries, fallback: '', width: 260, emptyIsNull: true },
    sw('EnableRealtimeMonitor', 'web_admin_library_realtime'),
    isShows && sw('EnableAutomaticSeriesGrouping', 'web_admin_library_merge_series'),
    !isMusic && !isBooks && sw('EnableEmbeddedTitles', 'web_admin_library_embedded_titles'),
    !isMusic && !isBooks && sw('EnableEmbeddedExtrasTitles', 'web_admin_library_embedded_extras'),
    isShows && sw('EnableEmbeddedEpisodeInfos', 'web_admin_library_embedded_episodes'),
    type === 'movies' && sw('AutomaticallyAddToCollection', 'web_admin_library_add_to_collection'),
    type === 'homevideos' && sw('EnablePhotos', 'web_admin_library_photos'),
    isMusic && sw('EnableLUFSScan', 'web_admin_library_lufs'),
    isShows && { path: ['options', 'SeasonZeroDisplayName'], kind: 'text', label: 'web_admin_library_season_zero', width: 180, maxLength: 64 },
  ]
  return fields.filter((f) => f !== false)
}

/** After the refresh interval. */
export const metadataFields = (isMusic: boolean): Field[] => [sw('SaveLocalMetadata', 'web_admin_library_save_local'), ...(isMusic ? [sw('SaveLyricsWithMedia', 'web_admin_library_save_lyrics')] : [])]

/** After the subtitle fetchers. */
export const SUBTITLE_FIELDS: readonly Field[] = [
  sw('RequirePerfectSubtitleMatch', 'web_admin_library_perfect_match'),
  sw('SkipSubtitlesIfAudioTrackMatches', 'web_admin_library_skip_audio'),
  sw('SkipSubtitlesIfEmbeddedSubtitlesPresent', 'web_admin_library_skip_embedded'),
  { path: ['options', 'AllowEmbeddedSubtitles'], kind: 'select', label: 'web_admin_library_embedded_subtitles', options: EMBEDDED, optionLabel: 'web_admin_library_embedded_', fallback: 'AllowAll', width: 160 },
  sw('SaveSubtitlesWithMedia', 'web_admin_library_save_subtitles'),
]

/** Not for music. */
export const EXTRACTION_FIELDS: readonly Field[] = [
  sw('EnableChapterImageExtraction', 'web_admin_library_chapters'),
  sw('ExtractChapterImagesDuringLibraryScan', 'web_admin_library_chapters_scan', true),
  sw('EnableTrickplayImageExtraction', 'web_admin_library_trickplay'),
  sw('ExtractTrickplayImagesDuringLibraryScan', 'web_admin_library_trickplay_scan', true),
  sw('SaveTrickplayWithMedia', 'web_admin_library_trickplay_with_media', true),
]
