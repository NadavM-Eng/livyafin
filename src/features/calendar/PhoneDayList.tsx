// The phone's list of days (Agenda, and Week and Day on a phone): a hairline and a heading per day ("Today · Monday, December 7"), then its rows.
import { PhoneDayHeading } from './PhoneDayHeading'
import styles from './PhoneDayList.module.css'
import { CalendarRow } from './CalendarRow'
import type { CalendarDay } from './types'

export function PhoneDayList({ days, view }: { days: readonly CalendarDay[]; view: string }) {
  return (
    <div className={styles.list} data-calendar-days={view}>
      {days.map((d) => (
        <section key={d.day} className={styles.block} data-calendar-day={d.day}>
          <PhoneDayHeading day={d.day} />
          {d.entries.map((e) => (
            <CalendarRow key={e.key} entry={e} look="phone" />
          ))}
        </section>
      ))}
    </div>
  )
}
