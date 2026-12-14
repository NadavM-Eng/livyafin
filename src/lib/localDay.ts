// Local-day arithmetic on `Date`s (day keys, midnight, calendar-day and month steps) shared by the calendar, the TV guide and the admin panel.

/** `YYYY-MM-DD` of the local calendar day of `d`. */
export function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  const day = d.getDate()
  return `${String(y).padStart(4, '0')}-${m < 10 ? '0' : ''}${m}-${day < 10 ? '0' : ''}${day}`
}

/** Local midnight of the day of `d`. */
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** `n` calendar days later at local midnight. Calendar arithmetic, not 24-hour steps, so a DST change never skips or repeats a day. */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

/** First day of the month `n` months later (the day of month is not kept, so 31 January + 1 is 1 February). */
export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}
