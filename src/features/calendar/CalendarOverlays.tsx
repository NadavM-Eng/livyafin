// Provides the calendar's context and draws what opens over it: the hover bubble (400 ms in, 100 ms out), the right-click menu, the "N more" day list, the details (a sheet on phones), a show's seasons dialog (Request content's) and the notice after a request.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RequestNotice } from '../common/requests/RequestNotice'
import { SeasonsDialog } from '../common/requests/SeasonsDialog'
import { CalModal } from './CalModal'
import { Popover } from '../../ui/web/Popover'
import cal from '../../ui/webLook/webLook.module.css'
import { BUBBLE_IN_MS, BUBBLE_OUT_MS, CalendarUiContext, type CalendarUi } from './calendarUiContext'
import type { PopoverAnchor } from '../../ui/web/Popover'
import { DayListPopup } from './DayListPopup'
import { DetailsDialog } from './DetailsDialog'
import { EntryMenu } from './EntryMenu'
import { HoverBubble } from './HoverBubble'
import type { CalendarDay, CalendarEntry } from './types'
import { useEntryActions } from './useEntryActions'

export type CalendarOverlaysProps = {
  locale: string
  now: number
  today: Date
  phone: boolean
  requested: ReadonlySet<string> | undefined
  openDayView: (day: string) => void
  children: ReactNode
}

export function CalendarOverlays({ locale, now, today, phone, requested, openDayView, children }: CalendarOverlaysProps) {
  const { t } = useTranslation()
  const actions = useEntryActions()
  const [details, setDetails] = useState<CalendarEntry | null>(null)
  const [menu, setMenu] = useState<{ entry: CalendarEntry; anchor: PopoverAnchor } | null>(null)
  const [dayList, setDayList] = useState<{ day: CalendarDay; anchor: HTMLElement } | null>(null)
  const [bubble, setBubble] = useState<{ entry: CalendarEntry; el: HTMLElement } | null>(null)
  // the open details sheet on a phone, which the request notice must stay clear of
  const [sheetEl, setSheetEl] = useState<HTMLDivElement | null>(null)
  const bubbleTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(bubbleTimer.current), [])

  const hoverEntry = useCallback(
    (entry: CalendarEntry, el: HTMLElement) => {
      if (phone) return
      window.clearTimeout(bubbleTimer.current)
      bubbleTimer.current = window.setTimeout(() => setBubble({ entry, el }), BUBBLE_IN_MS)
    },
    [phone],
  )
  const leaveEntry = useCallback(() => {
    window.clearTimeout(bubbleTimer.current)
    bubbleTimer.current = window.setTimeout(() => setBubble(null), BUBBLE_OUT_MS)
  }, [])

  // the requests sent from here count as requested at once
  const allRequested = useMemo(() => {
    if (actions.sent.size === 0) return requested
    return new Set([...(requested ?? []), ...actions.sent])
  }, [requested, actions.sent])

  const ui = useMemo<CalendarUi>(
    () => ({
      locale,
      now,
      today,
      phone,
      requested: allRequested,
      actions,
      openDetails: (entry) => {
        setBubble(null)
        setMenu(null)
        setDetails(entry)
      },
      openMenu: (entry, anchor) => {
        setBubble(null)
        setMenu({ entry, anchor })
      },
      hoverEntry,
      leaveEntry,
      openDayList: (day, anchor) => setDayList({ day, anchor }),
      openDayView,
    }),
    [locale, now, today, phone, allRequested, actions, hoverEntry, leaveEntry, openDayView],
  )

  return (
    <CalendarUiContext.Provider value={ui}>
      {children}
      {bubble && !menu && !details && <HoverBubble entry={bubble.entry} anchor={bubble.el} locale={locale} />}
      {menu && <EntryMenu entry={menu.entry} at={menu.anchor} onClose={() => setMenu(null)} />}
      <Popover
        open={dayList != null}
        anchor={dayList?.anchor ?? null}
        onClose={() => setDayList(null)}
        label={t('web_calendar_open_day')}
        listKeys
        className={cal.cal}
        data-calendar-popup="day-list"
      >
        {dayList && <DayListPopup day={dayList.day} onClose={() => setDayList(null)} />}
      </Popover>
      <CalModal
        open={details != null}
        onClose={() => setDetails(null)}
        label={details?.event.title ?? t('web_calendar_details')}
        data-calendar-popup="details"
      >
        {details && (
          <div ref={setSheetEl} style={{ display: 'contents' }}>
            <DetailsDialog entry={details} onClose={() => setDetails(null)} />
          </div>
        )}
      </CalModal>
      <SeasonsDialog flow={actions.flow} />
      <RequestNotice flow={actions.flow} above={phone && details ? sheetEl : null} />
    </CalendarUiContext.Provider>
  )
}
