// One row of a calendar list (Agenda, Day, the phone lists): the time, the type mark, the title over the episode line, then Play; the Day view adds the type and "Film · 2026", the phone a green play mark when the file is there.
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import cal from '../../ui/webLook/webLook.module.css'
import agenda from './AgendaView.module.css'
import day from './DayView.module.css'
import { EpisodeLine } from './EpisodeLine'
import { typeLabel } from './entryText'
import phone from './PhoneRow.module.css'
import { RowPlay } from './RowPlay'
import { RowTime } from './RowTime'
import { TypeMark } from './TypeMark'
import type { CalendarEntry } from './types'
import { useEntryProps } from './useEntryProps'
import { LineIcon } from '../../ui/web/LineIcon'

const LOOKS = { agenda, day, phone }

export function CalendarRow({ entry, look }: { entry: CalendarEntry; look: keyof typeof LOOKS }) {
  const { t } = useTranslation()
  const props = useEntryProps(entry)
  const s = LOOKS[look]
  const unmonitored = entry.event.monitored === false
  return (
    <div {...props} className={clsx(cal.interactive, s.row, unmonitored && s.unmonitored)}>
      <RowTime entry={entry} className={s.time} />
      <TypeMark kind={entry.kind} hollow={unmonitored} className={s.mark} />
      <span className={s.main}>
        <span dir="auto" className={clsx(cal.title, s.title)}>
          {entry.event.title}
        </span>
        <EpisodeLine entry={entry} film={look === 'day' ? 'year' : undefined} className={clsx(look === 'phone' && cal.title, s.line)} />
      </span>
      {look === 'agenda' && <RowPlay entry={entry} />}
      {look === 'day' && (
        <>
          <span className={s.type}>{typeLabel(t, entry.kind)}</span>
          <span className={s.playCol}>
            <RowPlay entry={entry} />
          </span>
        </>
      )}
      {look === 'phone' && entry.available && !entry.collapsed && (
        <span className={s.play}>
          <LineIcon name="playFilled" size={16} />
        </span>
      )}
    </div>
  )
}
