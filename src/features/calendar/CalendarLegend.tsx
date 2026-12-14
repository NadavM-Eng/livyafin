// The legend under the grid: the four type marks named, and the play mark for "In your library".
import { useTranslation } from 'react-i18next'
import styles from './CalendarLegend.module.css'
import { TypeMark } from './TypeMark'
import type { EntryKind } from './types'
import { LineIcon } from '../../ui/web/LineIcon'

const KINDS: [EntryKind, string][] = [
  ['episode', 'web_calendar_type_episode'],
  ['cinema', 'web_calendar_type_cinema'],
  ['digital', 'web_calendar_type_digital'],
  ['physical', 'web_calendar_type_physical'],
]

export function CalendarLegend() {
  const { t } = useTranslation()
  return (
    <ul className={styles.legend} data-calendar-legend>
      {KINDS.map(([k, key]) => (
        <li key={k} className={styles.item}>
          <TypeMark kind={k} />
          {t(key)}
        </li>
      ))}
      <li className={styles.item}>
        <span className={styles.play}>
          <LineIcon name="playFilled" size={12} />
        </span>
        {t('web_calendar_in_library')}
      </li>
    </ul>
  )
}
