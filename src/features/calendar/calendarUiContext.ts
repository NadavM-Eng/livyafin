// What every calendar view reaches through context: the shared clock and locale, request state, and the actions that open the details, the right-click menu and the day list.
import { createContext, useContext } from 'react'
import type { CalendarDay, CalendarEntry } from './types'
import type { PopoverAnchor } from '../../ui/web/Popover'
import type { EntryActions } from './useEntryActions'

export interface CalendarUi {
  locale: string
  /** Now (ms), refreshed every minute: "Late", the Day view's now line, "aired 4 hours ago". */
  now: number
  /** Local midnight of today. */
  today: Date
  /** Phone layout (< 700 wide): sheets instead of pop-ups. */
  phone: boolean
  /** The person's own requests, when Seerr is linked. */
  requested: ReadonlySet<string> | undefined
  openDetails: (entry: CalendarEntry) => void
  openMenu: (entry: CalendarEntry, anchor: PopoverAnchor) => void
  /** "N more": the whole day under the cell. */
  openDayList: (day: CalendarDay, anchor: HTMLElement) => void
  /** Day view of a day (the day number in Month, "Open in Day view"). */
  openDayView: (day: string) => void
  actions: EntryActions
}

export const CalendarUiContext = createContext<CalendarUi | null>(null)

export function useCalendarUi(): CalendarUi {
  const ui = useContext(CalendarUiContext)
  if (!ui) throw new Error('useCalendarUi() outside the calendar page')
  return ui
}
