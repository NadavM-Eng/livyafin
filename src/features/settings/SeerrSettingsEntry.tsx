// The Seerr integration row in Settings: how this person stands with Requests (through the server, ask for access, unavailable), with Retry.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { refreshSeerr, useSeerrSession, type SeerrStatus } from '../../api/seerr'
import { ListItem } from '../../ui'
import styles from './SeerrSettingsEntry.module.css'
import { WebButton } from '../../ui/web/WebButton'
import { WebDialog } from '../../ui/web/WebDialog'

export type SeerrSettingsEntryProps = {
  className?: string
}

/** The summary under the row, per standing. */
const SUMMARY: Record<SeerrStatus, string> = {
  unavailable: 'unavailable',
  checking: 'web_seerr_checking',
  linked: 'web_seerr_via_server',
  error: 'voice_error_server',
  noAccount: 'web_request_access_title',
  notEligible: 'web_request_access_not_eligible_title',
}

/**
 * The "Seerr integration" settings entry (Settings > More, `AppPreference.SeerrIntegration`) for the settings screen
 * to mount. Web (owner, 2026-12-11): nobody signs in to Seerr, so upstream's add, remove and sign-in-again flows are
 * gone; the row says how this person stands (connected through the server, ask for access, not available), and when
 * Seerr is not available a click explains it and offers Retry.
 */
export function SeerrSettingsEntry({ className }: SeerrSettingsEntryProps) {
  const { t } = useTranslation()
  const seerr = useSeerrSession()
  const [info, setInfo] = useState(false)
  const close = () => setInfo(false)
  return (
    <>
      <ListItem
        className={className}
        headline={t('seerr_integration')}
        supporting={t(SUMMARY[seerr.status])}
        onClick={() => {
          if (seerr.status === 'unavailable' || seerr.status === 'error') setInfo(true)
        }}
        disabled={seerr.status === 'checking'}
      />
      <WebDialog
        open={info}
        onClose={close}
        title={t('seerr_integration')}
        buttons={
          <>
            <WebButton kind="text" onClick={close}>
              {t('cancel')}
            </WebButton>
            <WebButton
              kind="primary"
              onClick={() => {
                close()
                void refreshSeerr()
              }}
            >
              {t('retry')}
            </WebButton>
          </>
        }
      >
        <p className={styles.body}>{seerr.available === false && seerr.error ? t('web_seerr_unreachable') : t('web_seerr_unavailable')}</p>
      </WebDialog>
    </>
  )
}
