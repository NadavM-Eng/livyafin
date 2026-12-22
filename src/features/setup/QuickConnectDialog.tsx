// The Quick Connect dialog of the sign-in page (designer, boards QC-*, redrawn): one centred column with the QR large at the top, then "or type a code" and the code in boxes, "Use name and password" and Close; it signs this screen in by itself and says as whom.
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { onOtherServer } from '../../api/config'
import { deviceFromUserAgent } from '../../api/qcPopup/device'
import type { SavedServer } from '../../api/session'
import { nav } from '../../app/nav'
import { CircularProgress, Dialog } from '../../ui'
import { qcDeviceLabel } from '../../api/qcPopup/qcPopupText'
import { QcCodeBoxes } from '../../ui/text/QcCodeBoxes'
import styles from './QuickConnectDialog.module.css'
import { QuickConnectQr } from './QuickConnectQr'
import { errorDetail } from './setupHelpers'
import { WebButton } from '../../ui/web/WebButton'
import { useQuickConnectSignIn } from './useQuickConnectSignIn'
import { LineIcon } from '../../ui/web/LineIcon'

export type QuickConnectDialogProps = {
  server: SavedServer
  onClose: () => void
  /** Signed in: the session is current. */
  onSuccess: () => void
  /** "Use name and password": the sign-in page's own name and password panel. */
  onUsePassword: () => void
  /** Quick Connect answered 401 (switched off on the server since the page asked). */
  onQuickConnectRejected?: () => void
}

/** How long "Signed in as …" stays before Home opens (designer, QC-States 4). */
const SIGNED_IN_MS = 1200

/**
 * Upstream: SwitchUserContent's Quick Connect dialog (code shown, polling every 5 s until another signed-in device
 * approves it). Web (owner, designer): the QR first, large and centred where a phone camera finds it, and the typed code
 * as a quiet second way under "or type a code"; the buttons are the app's standard button, the footer's as quiet text
 * buttons (owner, card d23); Jellyfin forgetting a code (404 while polling) is "This code ran out" with New code as the
 * main button and the QR faded; after the sign-in the dialog says as whom before Home opens.
 */
export function QuickConnectDialog({ server, onClose, onSuccess, onUsePassword, onQuickConnectRejected }: QuickConnectDialogProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { state, failures, newCode } = useQuickConnectSignIn(server, { onRejected: onQuickConnectRejected })
  const passwordRef = useRef<HTMLButtonElement>(null)
  const newCodeRef = useRef<HTMLButtonElement>(null)
  const done = useRef(onSuccess)
  useEffect(() => {
    done.current = onSuccess
  })
  // how this screen shows on the phone: the same closed-list words our server uses for it
  const [device] = useState(() => deviceFromUserAgent(typeof navigator === 'undefined' ? '' : navigator.userAgent))

  // signed in: say as whom, then Home
  useEffect(() => {
    if (state.kind !== 'signed_in') return
    const timer = setTimeout(() => done.current(), SIGNED_IN_MS)
    return () => clearTimeout(timer)
  }, [state.kind])

  // the main button takes focus when the code ran out
  useEffect(() => {
    if (state.kind === 'expired' || state.kind === 'error') newCodeRef.current?.focus({ preventScroll: true })
  }, [state.kind])

  if (state.kind === 'signed_in') {
    return (
      <Dialog open onClose={onClose} variant="basic" label={t('web_qc_title')} className={styles.dialog} phoneSheet={false}>
        <div className={styles.signedIn} role="status" data-quick-connect-signed-in>
          <LineIcon name="check" size={36} strokeWidth={2.2} className={styles.check} />
          <p className={styles.signedInTitle}>{t('web_qc_signed_in_as', { name: state.name })}</p>
          <p className={styles.opening}>
            <CircularProgress size={16} />
            <span>{t('web_qc_opening')}</span>
          </p>
        </div>
      </Dialog>
    )
  }

  const code = state.kind === 'waiting' || state.kind === 'expired' ? state.code : null
  const expired = state.kind === 'expired'
  const broken = state.kind === 'error'
  const detail = broken ? errorDetail(t, state.error) : null
  // the QR opens this site on the phone, and a phone is signed in there to the site's own server: on another one, only the code
  const scan = !onOtherServer()
  return (
    <Dialog open onClose={onClose} variant="basic" label={t('web_qc_title')} className={styles.dialog} phoneSheet={false} initialFocus={() => passwordRef.current}>
      <div className={styles.inner} data-quick-connect-dialog>
        <header className={styles.head}>
          <h2 className={styles.title}>{t('web_qc_title')}</h2>
          <p className={styles.showsAs}>
            {t('web_qc_scan_device')}{' '}
            {/* page-language text from the closed list, isolated in the page's direction */}
            <bdi dir={i18n.dir(i18n.language)} className={styles.device} data-quick-connect-shows-as>
              {t('web_qc_popup_quoted', { text: qcDeviceLabel(t, device) })}
            </bdi>
          </p>
        </header>
        {/* the QR first, large and centred, where a phone camera finds it (owner; designer, boards QC-*, redrawn) */}
        {scan && (
          <>
            <div className={styles.scan}>
              {/* no number is asked for a code that ran out: the QR fades and points at the plain page */}
              <QuickConnectQr
                code={state.kind === 'waiting' ? state.code : null}
                layout="dialog"
                dim={expired || broken}
                note={expired ? t('web_qc_expired') : undefined}
              />
            </div>
            <div className={styles.orType} aria-hidden="true">
              <span className={styles.rule} />
              <span className={styles.orWord}>{t('web_qc_or_type')}</span>
              <span className={styles.rule} />
            </div>
          </>
        )}
        {/* the typed code: the quiet second way */}
        <section className={styles.typed} aria-label={t('web_qc_or_type')}>
          <p className={styles.steps}>{t('web_qc_type_steps')}</p>
          {code ? (
            <QcCodeBoxes code={code} spent={expired} className={styles.codeBoxes} testId="quick-connect-code" />
          ) : (
            !broken && (
              <div className={styles.starting}>
                <CircularProgress size={24} label={t('loading')} />
              </div>
            )
          )}
          {state.kind === 'waiting' && (
            <p className={styles.waiting}>
              <CircularProgress size={14} />
              <span>
                {t('web_qc_waiting')} {t('web_qc_valid')}
              </span>
            </p>
          )}
          {/* said under the QR; screen readers hear it with the way on (shown here where there is no QR) */}
          {expired && (
            <p className={scan ? 'visually-hidden' : styles.problem} role="alert" data-quick-connect-expired>
              {t('web_qc_expired')} {t('web_qc_expired_hint')}
            </p>
          )}
          {broken && (
            <p className={styles.problem} role="alert" data-testid="login-error">
              <strong>{t('web_quick_connect_error')}</strong>
              {detail && <span>{detail}</span>}
            </p>
          )}
          <WebButton
            ref={newCodeRef}
            kind={expired || broken ? 'primary' : 'outline'}
            onClick={newCode}
            disabled={state.kind === 'starting'}
            data-quick-connect-new-code
          >
            <LineIcon name="refresh" size={16} strokeWidth={2} />
            {t('web_qc_new_code')}
          </WebButton>
          {broken && failures > 2 && (
            <WebButton kind="outline" size={32} className={clsx(styles.text, styles.accent)} onClick={() => void navigate(nav.debug())}>
              {t('show_debug_info')}
            </WebButton>
          )}
        </section>
        <footer className={styles.footer}>
          <WebButton
            kind="outline"
            ref={passwordRef}
            className={clsx(styles.text, styles.accent, styles.password)}
            onClick={onUsePassword}
            data-quick-connect-use-password
          >
            <LineIcon name="key" size={18} strokeWidth={1.8} />
            {t('web_qc_use_password')}
          </WebButton>
          <WebButton kind="outline" className={clsx(styles.text, styles.close)} onClick={onClose} data-quick-connect-close>
            {t('web_qc_close')}
          </WebButton>
        </footer>
      </div>
    </Dialog>
  )
}
