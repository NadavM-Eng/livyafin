// The warning before an empty password is accepted (boards SU-Password-Empty, FP-Empty): our own dialog, never the browser's confirm(); "Choose a password" is the default, and with Request content through our server it says requests need a password.
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { seerrViaServer } from '../../api/seerr/client'
import { isolate } from '../../lib/bidi'
import { Dialog } from '../../ui'
import { WebButton } from '../../ui/web/WebButton'
import styles from './EmptyPasswordDialog.module.css'
import { LineIcon } from '../../ui/web/LineIcon'

export type EmptyPasswordDialogProps = {
  name: string
  onChoose: () => void
  onContinue: () => void
}

export function EmptyPasswordDialog({ name, onChoose, onContinue }: EmptyPasswordDialogProps) {
  const { t } = useTranslation()
  const choose = useRef<HTMLButtonElement>(null)
  return (
    <Dialog open variant="basic" label={t('web_signup_nopw_title')} onClose={onChoose} initialFocus={() => choose.current} className={styles.dialog}>
      <div className={styles.body} data-empty-password>
        <LineIcon name="warn" size={30} strokeWidth={1.8} className={styles.icon} />
        <h2 className={styles.title}>{t('web_signup_nopw_title')}</h2>
        <p className={styles.text}>{t('web_signup_nopw_body', { name: isolate(name) })}</p>
        {seerrViaServer() && (
          <p className={styles.text} data-empty-password-requests>
            {t('web_signup_nopw_no_requests')}
          </p>
        )}
        <div className={styles.actions}>
          <WebButton ref={choose} kind="primary" size={48} fullWidth onClick={onChoose}>
            {t('web_signup_nopw_choose')}
          </WebButton>
          <WebButton kind="outline" size={48} fullWidth className={styles.risky} onClick={onContinue} data-empty-continue>
            {t('web_signup_nopw_continue')}
          </WebButton>
        </div>
      </div>
    </Dialog>
  )
}
