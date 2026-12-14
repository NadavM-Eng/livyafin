// The one way the admin panel says when something happened (relative up to a week, then the date), the day label of date columns, and the parts the full task-page time is built from.
import { capitalize, dayWord, relativeTime } from '../../../lib/relativeTime'
import { DAY_MS, localDay } from './calendar'

/** Calendar days from `ms` to `now` (1 = yesterday, -1 = tomorrow), rounded so a daylight-saving change does not matter. */
export const daysApart = (ms: number, now: number): number => Math.round((localDay(now) - localDay(ms)) / DAY_MS)

/** "Dec 4", with the year only when it is not the year of `now`. */
export function dateText(ms: number, now: number, lang: string): string {
  const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear()
  return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) }).format(ms)
}

/**
 * The one way the admin panel says when something happened (owner, d07): "Now", "5 minutes ago", "7 hours ago" under a
 * day, then "Yesterday", "2 days ago" up to a week, then the date ("Dec 4", the year only when it is not this year).
 * Capitalised at the start unless `midSentence` ("Last seen 2 days ago"); "–" for an unknown time (0 or NaN).
 */
export function adminWhen(ms: number, now: number, lang: string, midSentence = false): string {
  if (!ms || !Number.isFinite(ms)) return '–'
  const ago = now - ms
  const days = daysApart(ms, now)
  const text =
    ago < DAY_MS
      ? relativeTime(-Math.max(0, ago), lang, { round: Math.floor, units: ['hour', 'minute'], nowUnder: 60_000 })
      : days <= 7
        ? relativeTime(-days * DAY_MS, lang, { units: ['day'] })
        : dateText(ms, now, lang)
  return midSentence ? text : capitalize(text, lang)
}

/** A day heading or date column (a separate column shows the time): "Today", "Yesterday", else the date. */
export function dayLabel(ms: number, now: number, lang: string): string {
  const days = daysApart(ms, now)
  // daysApart counts the past as positive, the shared dayWord the future
  return days === 0 || days === 1 ? dayWord(-days, lang) : dateText(ms, now, lang)
}
