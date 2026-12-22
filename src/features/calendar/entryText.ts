// Words for an entry that several parts share: the type name, the episode line ("S01E01 · Departure"), the finale label, the hover tip's lines.
import type { TFunction } from 'i18next'
import { episodeCode, formatShortDate, formatTime } from './calendarFormat'
import type { CalendarEntry, EntryKind } from './types'

const TYPE_KEYS: Record<EntryKind, string> = {
  episode: 'web_calendar_type_episode',
  cinema: 'web_calendar_type_cinema',
  digital: 'web_calendar_type_digital',
  physical: 'web_calendar_type_physical',
  anime: 'web_calendar_type_anime',
  other: 'web_calendar_type_episode',
}

export const typeLabel = (t: TFunction, kind: EntryKind): string => t(TYPE_KEYS[kind])

/** The code ("S01E01", "S01E01–E04") of an episode entry, or null. */
export const entryCode = (e: CalendarEntry): string | null => episodeCode(e.season, e.episodeFrom, e.episodeTo)

/** The episode's own name, "N episodes" for a group, "TBA" when not announced; null for films. */
export function entryName(t: TFunction, e: CalendarEntry): string | null {
  if (e.kind !== 'episode' && e.kind !== 'anime') return null
  if (e.collapsed) return t('web_calendar_episodes', { count: e.events.length })
  return e.event.episodeTitle?.trim() || t('web_calendar_tba')
}

/** The release year of a film from its subtitle (the plugin sends the year there) or its date. */
export function filmYear(e: CalendarEntry): string {
  const m = /\b(\d{4})\b/.exec(e.event.subtitle ?? '')
  return m ? m[1] : e.day.slice(0, 4)
}

export function finaleLabel(t: TFunction, finale: string | null): string | null {
  if (!finale) return null
  if (finale === 'season') return t('web_calendar_finale_season')
  if (finale === 'series') return t('web_calendar_finale_series')
  if (finale === 'midseason') return t('web_calendar_finale_midseason')
  return t('web_calendar_finale')
}

/** Isolates for plain text (a tip has no elements): left to right for codes and times, its own direction for names. */
const ltr = (s: string) => `\u2066${s}\u2069`
const own = (s: string) => `\u2068${s}\u2069`

/**
 * The hover tip's lines under the title (the TipLayer draws the title bold): the episode line, the type with the date
 * and the time, and "In your library"; never the source.
 */
export function entryTipText(t: TFunction, e: CalendarEntry, locale: string): string {
  const lines: string[] = []
  if (e.kind === 'episode' || e.kind === 'anime') {
    const code = entryCode(e)
    const name = entryName(t, e)
    lines.push([code && ltr(code), name && own(name)].filter(Boolean).join(' · '))
  }
  const time = !e.allDay && e.showTime ? ` · ${ltr(formatTime(e.at, locale))}` : ''
  lines.push(`${typeLabel(t, e.kind)} · ${formatShortDate(e.at, locale)}${time}`)
  if (e.available) lines.push(t('web_calendar_in_library'))
  return lines.join('\n')
}
