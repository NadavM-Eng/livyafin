// "Sign in with your phone" (boards FP-First, FP-Phone-First): Jellyfin's Quick Connect code in big digits, three steps, and "New code"; a signed-in phone lets this screen in, no new password needed.
import { useTranslation } from 'react-i18next'
import { onOtherServer } from '../../api/config'
import type { QcAnnounceBody } from '../../api/qcPopup/types'
import type { SavedServer } from '../../api/session'
import { toast } from '../../app/toast'
import { CircularProgress } from '../../ui'
import { WebButton } from '../../ui/web/WebButton'
import styles from './PhoneFirst.module.css'
import { QuickConnectQr } from './QuickConnectQr'
import { useQuickConnectSignIn } from './useQuickConnectSignIn'
import { LineIcon } from '../../ui/web/LineIcon'

export type PhoneFirstProps = {
  server: SavedServer
  /** Signed in through the phone. */
  onSignedIn: () => void
  /**
   * Whom this sign-in is for, when the page knows: their open Wholphin Web pages then show "Someone wants to sign in as
   * you" (only with QC_POPUP_ENABLED). Never the code or this device's name (security review 4, Q1 and Q3).
   */
  person?: QcAnnounceBody | null
}

export function PhoneFirst({ server, onSignedIn, person = null }: PhoneFirstProps) {
  const { t } = useTranslation()
  const { state, newCode } = useQuickConnectSignIn(server, {
    announceFor: person,
    onSignedIn: (name) => {
      // option E: this screen says who it is now signed in as (the phone may have been anyone's at home)
      toast(t('web_qc_signed_in_as', { name }), { long: true })
      onSignedIn()
    },
  })
  const code = state.kind === 'waiting' || state.kind === 'signed_in' ? state.code : null
  const failed = state.kind === 'expired' || state.kind === 'error' ? state.kind : null

  return (
    <section className={styles.box} data-reset-phone>
      <div className={styles.head}>
        <LineIcon name="phone" size={24} strokeWidth={1.8} className={styles.headIcon} />
        <h2 className={styles.title}>{t('web_reset_phone_title')}</h2>
      </div>
      <p className={styles.text}>{t('web_reset_phone_intro')}</p>
      {code ? (
        <div className={styles.code} dir="ltr" role="img" aria-label={code.split('').join(' ')} data-testid="quick-connect-code">
          {code.split('').map((d, i) => (
            <span key={i} className={styles.digit}>
              {d}
            </span>
          ))}
        </div>
      ) : (
        !failed && (
          <div className={styles.codeWait}>
            <CircularProgress size={28} label={t('loading')} />
          </div>
        )
      )}
      <ol className={styles.steps}>
        {(['web_reset_step1', 'web_reset_step2', 'web_reset_step3'] as const).map((k, i) => (
          <li key={k} className={styles.step}>
            <span className={styles.stepNo}>{i + 1}</span>
            <span>{t(k)}</span>
          </li>
        ))}
      </ol>
      {/* owner: a phone already signed in can scan this instead of typing the code */}
      {code && !onOtherServer() && <QuickConnectQr code={code} />}
      <div className={styles.status} role="status">
        {failed ? (
          <span className={styles.statusText}>{failed === 'expired' ? t('web_quick_connect_expired') : t('web_quick_connect_error')}</span>
        ) : (
          <>
            <CircularProgress size={14} />
            <span className={styles.statusText}>
              {t('web_reset_waiting_phone')} {t('web_reset_code_valid')}
            </span>
          </>
        )}
        <WebButton kind="outline" onClick={newCode} data-reset-new-code>
          {t('web_reset_new_code')}
        </WebButton>
      </div>
    </section>
  )
}
