// The Day view: all-day releases first, a hairline, then timed rows with the time, title and episode line, type and Play; the "Now" line on today.
import { formatTime } from './calendarFormat'
import { useCalendarUi } from './calendarUiContext'
import { CalendarRow } from './CalendarRow'
import styles from './DayView.module.css'
import type { CalendarDay } from './types'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { dayKey } from '../../lib/localDay'

export function DayView({ day }: { day: CalendarDay }) {
  const ui = useCalendarUi()
  const { t } = useTranslation()
  const allDay = day.entries.filter((e) => e.allDay)
  const timed = day.entries.filter((e) => !e.allDay)
  const isToday = day.day === dayKey(ui.today)
  // the now line goes after the last release before now
  const nowIndex = isToday ? timed.filter((e) => e.at <= ui.now).length : -1
  const nowLine = (
    <div className={styles.now} data-calendar-now>
      <span className={styles.nowLabel}>
        {t('web_calendar_now')} <bdi dir="ltr">{formatTime(ui.now, ui.locale)}</bdi>
      </span>
      <span className={styles.nowRule} />
    </div>
  )
  return (
    <div className={styles.day} data-calendar-days="day" data-calendar-day={day.day}>
      {allDay.map((e) => (
        <CalendarRow key={e.key} entry={e} look="day" />
      ))}
      {allDay.length > 0 && timed.length > 0 && <hr className={styles.separator} />}
      {timed.map((e, i) => (
        <Fragment key={e.key}>
          {i === nowIndex && nowLine}
          <CalendarRow entry={e} look="day" />
        </Fragment>
      ))}
      {nowIndex === timed.length && timed.length > 0 && nowLine}
    </div>
  )
}
