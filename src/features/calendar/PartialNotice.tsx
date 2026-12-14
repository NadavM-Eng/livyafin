// The notice above the calendar when one source failed: "Some releases couldn't be loaded." with Try again and a dismiss cross; it never names the source.
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../ui/web/WebButton'
import styles from './PartialNotice.module.css'
import { LineIcon } from '../../ui/web/LineIcon'

export function PartialNotice({ onRetry, onDismiss }: { onRetry: () => void; onDismiss: () => void }) {
  const { t } = useTranslation()
  return (
    <div className={styles.notice} role="status" data-calendar-state="source-failed">
      <span className={styles.icon}>
        <LineIcon name="warn" size={18} />
      </span>
      <span className={styles.text}>{t('web_calendar_partial')}</span>
      <WebButton kind="outline" size={32} onClick={onRetry}>
        {t('web_calendar_try_again')}
      </WebButton>
      <WebButton kind="text" size={32} label={t('web_calendar_dismiss')} onClick={onDismiss} icon><LineIcon name="close" size={16} /></WebButton>
    </div>
  )
}
