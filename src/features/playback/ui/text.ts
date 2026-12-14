// Text helpers of the player UI: item title lines (BaseItem.subtitleLong), stream labels
// (SimpleMediaStream / StreamFormatting.mediaStreamDisplayTitle) and Kotlin `Duration.toString()` output.
import type { BaseItemDto, MediaSegmentType, MediaStream } from '@jellyfin/sdk/lib/generated-client/models'
import { formatAudioCodec, formatDate, formatSeasonEpisode, formatSubtitleCodec, type Translate } from '../../../lib/format'
import { languageName } from '../../../lib/language'

/** `BaseItem.subtitleLong`: "S01E02 - Name - Mar 8, 2022" for episodes, else the production year. */
export function itemSubtitleLong(t: Translate, item: BaseItemDto | null | undefined, locale?: string): string | null {
  if (!item) return null
  if (item.Type === 'Episode') {
    const parts = [
      formatSeasonEpisode(t, item.ParentIndexNumber, item.IndexNumber, item.IndexNumberEnd, true),
      item.Name,
      formatDate(item.PremiereDate, locale),
    ].filter((s): s is string => !!s && s.trim() !== '')
    return parts.length ? parts.join(' - ') : null
  }
  return item.ProductionYear != null ? String(item.ProductionYear) : null
}

/** Next Up / queue card title: "S1 E2 - Name" (`seasonEpisode` + name). */
export function episodeLine(t: Translate, item: BaseItemDto): string {
  const se = item.Type === 'Episode' ? formatSeasonEpisode(t, item.ParentIndexNumber, item.IndexNumber, item.IndexNumberEnd) : null
  return [se, item.Name].filter((s): s is string => !!s).join(' - ')
}

/** `mediaStreamDisplayTitle(includeFlags = true)`; the language named in `locale`, the app's language. */
export function streamDisplayTitle(t: Translate, s: MediaStream, locale?: string): string {
  const parts: string[] = [languageName(t, s.Language, locale)]
  if (s.Type === 'Audio') {
    const codec = formatAudioCodec(t, s.Codec, s.Profile)
    if (codec) parts.push(codec)
    if (s.ChannelLayout) parts.push(s.ChannelLayout)
  } else if (s.Type === 'Subtitle') {
    if (s.IsHearingImpaired) parts.push(t('subtitles_hearing_impaired'))
    const codec = formatSubtitleCodec(s.Codec)
    if (codec) parts.push(codec)
  }
  const name = parts.join(' ')
  const flags: string[] = []
  // Upstream prefers the server's LocalizedDefault / LocalizedForced / LocalizedExternal; those follow the server's
  // language, not the interface's, and put English words into a Hebrew label. The interface's own words are used.
  if (s.IsDefault) flags.push(t('default_track'))
  if (s.IsForced) flags.push(t('forced_track'))
  if (s.IsExternal) flags.push(t('external_track'))
  return flags.length ? `${name} (${flags.join(', ')})` : name
}

/** `SimpleMediaStream`: headline = stream title or display title; supporting = display title when titled. */
export function streamLabels(t: Translate, s: MediaStream, locale?: string): { headline: string; supporting: string | null } {
  const display = streamDisplayTitle(t, s, locale)
  const title = s.Title?.trim() ? s.Title : null
  return { headline: title ?? display, supporting: title ? display : null }
}

/** Playback speed label as upstream lists it (".25", "1.0", "2.0"). */
export function speedLabel(rate: number): string {
  if (Number.isInteger(rate)) return rate.toFixed(1)
  return String(rate).replace(/^0\./, '.')
}

/** Index of the chapter containing the position (ChapterRowOverlay.kt chapterIndex). */
export function currentChapterIndex(chapters: ReadonlyArray<{ startMs: number }>, positionMs: number): number {
  if (chapters.length === 0) return 0
  const after = chapters.findIndex((c) => c.startMs > positionMs)
  if (after < 0) return chapters.length - 1
  return Math.max(0, after - 1)
}

/** `skipStringRes` (W/ui/Formatting.kt:232-241). */
export function skipSegmentKey(type: MediaSegmentType | null | undefined): string {
  switch (type) {
    case 'Intro':
      return 'skip_segment_intro'
    case 'Outro':
      return 'skip_segment_outro'
    case 'Recap':
      return 'skip_segment_recap'
    case 'Preview':
      return 'skip_segment_preview'
    case 'Commercial':
      return 'skip_segment_commercial'
    default:
      return 'skip_segment_unknown'
  }
}
