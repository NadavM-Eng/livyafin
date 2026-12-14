// The time cell at the start of a calendar row: "All day", the clock time, or nothing.
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import cal from '../../ui/webLook/webLook.module.css'
import { formatTime } from './calendarFormat'
import { useCalendarUi } from './calendarUiContext'
import type { CalendarEntry } from './types'

export function RowTime({ entry, className }: { entry: CalendarEntry; className: string }) {
  const ui = useCalendarUi()
  const { t } = useTranslation()
  return (
    <span className={clsx(cal.secondary, className)}>
      {entry.allDay ? t('web_calendar_all_day') : entry.showTime ? <bdi dir="ltr">{formatTime(entry.at, ui.locale)}</bdi> : null}
    </span>
  )
}
