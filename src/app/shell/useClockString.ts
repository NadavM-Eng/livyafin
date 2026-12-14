import { useTranslation } from 'react-i18next'
import { formatTimeOfDay } from '../../lib/format'
import { useNow } from '../../lib/useNow'

/** LocalClock.kt refreshes the shared time string every 2 s. */
const CLOCK_TICK_MS = 2000

/**
 * Locale time string (12/24 h per locale, upstream `DateFormat.getTimeFormat`) refreshed every 2 s. It shows hours and
 * minutes only, so the time is held to the minute: the ticks in between change nothing and skip the render.
 */
export function useClockString(): string {
  const { i18n } = useTranslation()
  const locale = i18n.language
  const minute = useNow(CLOCK_TICK_MS, 60_000)
  return formatTimeOfDay(new Date(minute), locale)
}
