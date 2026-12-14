// One status of a title or a season: its mark and words in the status's colour ("Waiting for approval" with the bell), and an optional second line saying who, when or why.
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import cal from '../../../ui/webLook/webLook.module.css'
import type { RowStatus } from './requestStatus'
import { STATUS_KEY } from './requestText'
import styles from './StatusLine.module.css'
import { LineIcon } from '../../../ui/web/LineIcon'

export type StatusLineProps = {
  status: Exclude<RowStatus, 'none'>
  sub?: string | null
}

function Mark({ status }: { status: StatusLineProps['status'] }) {
  switch (status) {
    case 'waiting':
      return <LineIcon name="bell" size={16} strokeWidth={2.2} />
    case 'approved':
      return (
        <span className={cal.mirror}>
          <LineIcon name="open" size={16} strokeWidth={2.2} />
        </span>
      )
    case 'partly':
      return <i className={styles.hollow} />
    case 'library':
      return <LineIcon name="playFilled" size={14} />
    case 'gone':
      return <i className={styles.ring} />
    case 'declined':
      return <LineIcon name="close" size={16} strokeWidth={2.2} />
    case 'failed':
      return <LineIcon name="warn" size={16} />
  }
}

export function StatusLine({ status, sub }: StatusLineProps) {
  const { t } = useTranslation()
  return (
    <span className={styles.status} data-request-status={status}>
      <span className={clsx(styles.line, styles[status])}>
        <span className={styles.mark} aria-hidden>
          <Mark status={status} />
        </span>
        <span>{t(STATUS_KEY[status])}</span>
      </span>
      {sub && (
        <span className={styles.sub} data-request-sub>
          {sub}
        </span>
      )}
    </span>
  )
}
