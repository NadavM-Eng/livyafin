// Which layout the calendar uses at the current window width: phone below 700, the narrower desktop (3 lines per cell, no third Week line) below 1100.
import { useMediaQuery } from '../../lib/media'

const PHONE = '(max-width: 699.98px)'
const NARROW = '(max-width: 1099.98px)'

export type CalendarLayout = 'phone' | 'narrow' | 'wide'

export function useCalendarLayout(): CalendarLayout {
  const phone = useMediaQuery(PHONE)
  const narrow = useMediaQuery(NARROW)
  return phone ? 'phone' : narrow ? 'narrow' : 'wide'
}
