// The one mark at the end of a calendar line: the group's count and chevron, the green play mark, "Late", or the bell for a request.
import { useTranslation } from 'react-i18next'
import type { EndMark } from './calendarEntries'
import styles from './EntryEndMark.module.css'
import { LineIcon } from '../../ui/web/LineIcon'

export type EntryEndMarkProps = {
  mark: EndMark
  /** Group size and whether it is open. */
  count?: number
  expanded?: boolean
}

export function EntryEndMark({ mark, count, expanded }: EntryEndMarkProps) {
  const { t } = useTranslation()
  if (!mark) return null
  switch (mark) {
    case 'play':
      return (
        <span className={styles.play} data-end-mark="play">
          <LineIcon name="playFilled" size={12} />
          <span className={styles.sr}>{t('web_calendar_in_library')}</span>
        </span>
      )
    case 'late':
      return (
        <span className={styles.late} data-end-mark="late">
          {t('web_calendar_late')}
        </span>
      )
    case 'requested':
      return (
        <span className={styles.bell} data-end-mark="requested">
          <LineIcon name="bell" size={13} />
          <span className={styles.sr}>{t('web_calendar_requested')}</span>
        </span>
      )
    case 'group':
      return (
        <span className={styles.group} data-end-mark="group">
          <span dir="ltr">{count}</span>
          <LineIcon name={expanded ? 'chevronUp' : 'chevronDown'} size={14} />
        </span>
      )
  }
}
