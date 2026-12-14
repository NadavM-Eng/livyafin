// The Request content page's own wording: "Film · 2025", "Show · 2026 · 4 seasons", "Show · Season 2", the request date and the status's second line; years, numbers and codes are left-to-right isolates.
import { ltr } from '../../../lib/bidi'
import type { Translate as T } from '../../../lib/format'
import type { RowState } from './requestStatus'

/** "Film · 2025" (or "Film" without a date). */
export function filmLine(t: T, year: number | null): string {
  return year != null ? t('web_request_film_year', { year: ltr(year) }) : t('web_request_film_plain')
}

/** "Show · 2026 · 4 seasons", "Show · 2026" while the count is unknown, or "Show". */
export function showLine(t: T, year: number | null, seasons: number | null): string {
  if (year == null) return t('web_request_show_plain')
  if (seasons == null || seasons <= 0) return t('web_request_show_year', { year: ltr(year) })
  return t('web_request_show_seasons', { year: ltr(year), count: seasons })
}

/** "Season 1, 2" as one isolate. */
const list = (ns: readonly number[]) => ltr(ns.join(', '))

/** "Show · Season 2" / "Show · Seasons 1, 2" for a request (0, the specials, alone: "Show · Specials"); "Show" when it names none. */
export function requestedSeasonsLine(t: T, seasons: readonly number[]): string {
  const numbered = seasons.filter((n) => n > 0)
  if (numbered.length === 0) return seasons.includes(0) ? t('web_request_show_specials') : t('web_request_show_plain')
  if (numbered.length === 1) return t('web_request_show_season', { n: ltr(numbered[0]) })
  return t('web_request_show_season_list', { list: list(numbered) })
}

/**
 * The seasons dialog's main button for the ticked `seasons`: the numbered ones counted, the specials (0) named, so the
 * count matches the "4 seasons" above it: "Request 4 seasons and the specials", "Request the specials", or "Request".
 */
export function submitSeasonsLabel(t: T, seasons: readonly number[]): string {
  const count = seasons.filter((n) => n > 0).length
  const specials = seasons.includes(0)
  if (count === 0) return specials ? t('web_request_submit_specials') : t('web_request_request')
  return t(specials ? 'web_request_submit_seasons_specials' : 'web_request_submit_seasons', { count })
}

/** "Season 1 in your library" / "Seasons 1, 2 in your library". */
export function inLibraryLine(t: T, seasons: readonly number[]): string | null {
  if (seasons.length === 0) return null
  if (seasons.length === 1) return t('web_request_season_in_library', { n: ltr(seasons[0]) })
  return t('web_request_seasons_in_library', { list: list(seasons) })
}

/**
 * The date of a request: "Dec 6" in English, "6 בדצמבר" in Hebrew (the short Hebrew month is an abbreviation with a
 * geresh), with the year when it is not this year.
 */
export function formatRequestDate(iso: string | null | undefined, locale: string, now: Date = new Date()): string | null {
  const ms = iso ? Date.parse(iso) : NaN
  if (!Number.isFinite(ms)) return null
  const d = new Date(ms)
  const he = locale.split('-')[0].toLowerCase() === 'he'
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: he ? 'long' : 'short' }
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric'
  try {
    return new Intl.DateTimeFormat(locale, opts).format(d)
  } catch {
    return new Intl.DateTimeFormat('en', opts).format(d)
  }
}

const JUST_NOW_MS = 60_000

/** The status's second line: who asked and when, why it was declined, or which seasons are in the library. */
export function statusSubLine(t: T, row: RowState, locale: string, now: number = Date.now()): string | null {
  switch (row.status) {
    case 'waiting':
    case 'approved':
      if (row.by === 'other') return t('web_request_by_other')
      if (row.by === 'you' && row.askedAt) {
        const at = Date.parse(row.askedAt)
        if (Number.isFinite(at) && now - at < JUST_NOW_MS) return t('web_request_asked_just_now')
        const date = formatRequestDate(row.askedAt, locale, new Date(now))
        return date ? t('web_request_by_you_on', { date }) : null
      }
      return null
    case 'declined':
      return t('web_request_declined_reason')
    case 'partly':
      return inLibraryLine(t, row.seasonsInLibrary)
    default:
      return null
  }
}

/** The status's own words. */
export const STATUS_KEY = {
  waiting: 'web_request_status_waiting',
  approved: 'web_request_status_approved',
  partly: 'web_request_status_partly',
  library: 'web_request_status_in_library',
  gone: 'web_request_status_gone',
  declined: 'web_request_status_declined',
  failed: 'web_request_status_failed',
} as const
