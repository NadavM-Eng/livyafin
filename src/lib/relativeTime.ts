// "5 minutes ago", "in 3 hours", "tomorrow": a time from now in the page's language, one helper for the calendar, the
// Quick Connect pop-up, the sign-up page and the admin pages; each place keeps its own rounding and units. Also "Today".

const UNIT_MS = { day: 86_400_000, hour: 3_600_000, minute: 60_000 } as const
export type RelativeUnit = keyof typeof UNIT_MS
const ALL_UNITS: readonly RelativeUnit[] = ['day', 'hour', 'minute']

export type RelativeTimeOptions = {
  /** How part of a unit counts: Math.round (default), Math.floor or Math.ceil. */
  round?: (x: number) => number
  /** The units to say it in, largest first (default day, hour, minute). */
  units?: readonly RelativeUnit[]
  /** Closer than this many ms either way: "now". */
  nowUnder?: number
  /** Intl's `numeric`: 'auto' (default) says "tomorrow" and "this minute", 'always' "in 1 day" and "in 0 minutes". */
  numeric?: 'auto' | 'always'
}

/**
 * `ms` from now (negative = past), counted in the largest unit that the count in the next smaller unit fills
 * (90 seconds rounded is 2 minutes; 59 minutes 40 seconds rounded is 60 minutes, so 1 hour).
 */
export function relativeTime(ms: number, locale: string, o: RelativeTimeOptions = {}): string {
  const { round = Math.round, units = ALL_UNITS, nowUnder = 0, numeric = 'auto' } = o
  const fmt = new Intl.RelativeTimeFormat(locale, { numeric })
  const abs = Math.abs(ms)
  if (abs < nowUnder) return fmt.format(0, 'second')
  let i = units.length - 1
  let n = round(abs / UNIT_MS[units[i]])
  while (i > 0 && n * UNIT_MS[units[i]] >= UNIT_MS[units[i - 1]]) {
    i--
    n = round(abs / UNIT_MS[units[i]])
  }
  return fmt.format(ms < 0 ? -n : n, units[i])
}

/** First letter upper case in the locale ("today" becomes "Today"; Hebrew has no case and is unchanged). */
export function capitalize(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
}

/** "Yesterday", "Today", "Tomorrow" (or "in 3 days") for a whole-day offset from today, first letter upper case. */
export function dayWord(days: number, locale: string): string {
  return capitalize(new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day'), locale)
}
