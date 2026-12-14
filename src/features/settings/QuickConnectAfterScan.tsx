// The Quick Connect page after a phone scanned a QR (designer, board QC-Scan; owner: one screen): at home, our server's label for that device, a check with "On your home network" and the code filled in to compare; otherwise why, in plain words, and the code typed into six boxes; Approve, Not now and the warning either way.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { checkQrNonce } from '../../api/qcPopup/client'
import { qcDeviceLabel } from '../../api/qcPopup/qcPopupText'
import type { QuickConnectTap } from '../../api/qcPopup/quickConnectLink'
import type { QcDevice, QcQrCheck, QcQrWhy } from '../../api/qcPopup/types'
import { getSession } from '../../api/session'
import { CircularProgress } from '../../ui'
import { QcCodeBoxes } from '../../ui/text/QcCodeBoxes'
import { WebButton } from '../../ui/web/WebButton'
import { approveQuickConnect } from './approveQuickConnect'
import { QC_CODE_LENGTH, QcCodeField } from './QcCodeField'
import styles from './QuickConnectAfterScan.module.css'
import { LineIcon } from '../../ui/web/LineIcon'

/** Why the code is typed after a scan: our server's reason, no answer, a refused code, Not now, or a QR from a screen not at home. */
type Why = QcQrWhy | 'error' | 'failed' | 'not_now' | 'screen_away'

/** Each reason in plain words: what happened, and that the code on the screen is typed instead (owner). */
const WHY_TEXT: Record<Why, string> = {
  away: 'web_qc_why_away',
  stale: 'web_qc_why_stale',
  admin: 'web_qc_why_admin',
  error: 'web_qc_why_error',
  screen_away: 'web_qc_why_screen_away',
  failed: 'web_quick_connect_failed',
  not_now: 'web_qc_nothing_signed_in',
}

/** One check per number, however often the screen mounts (the first check uses the number up on our server). */
const checks = new Map<string, Promise<QcQrCheck | 'error'>>()
function checkOnce(authorization: string, nonce: string): Promise<QcQrCheck | 'error'> {
  let p = checks.get(nonce)
  if (!p) {
    p = checkQrNonce(authorization, nonce).catch(() => 'error' as const)
    checks.set(nonce, p)
  }
  return p
}

export type QuickConnectAfterScanProps = {
  /** A one-tap link (our server's number and the code); null: a QR from a screen that is not at home. */
  tap: QuickConnectTap | null
  /** Jellyfin approved it: the page says "Done" (naming the device when our server did) and leaves (owner). */
  onApproved: (device: QcDevice | null) => void
  /** Not now while typing: nothing to do here. */
  onLeave: () => void
}

/**
 * Option E (docs/spec/auth/qr-sign-in-research.md, qr-one-tap-plan.md): our server says whether one tap is allowed
 * and names the device from its own closed list, never from the link; administrators never get it (Q2). Only then is
 * the link's code filled in. Every approval is Jellyfin's Authorize with this session's own token and user id, run
 * only from a click; anything else (no one tap, a refused code, Not now) leaves the code to be typed.
 */
export function QuickConnectAfterScan({ tap, onApproved, onLeave }: QuickConnectAfterScanProps) {
  const { t, i18n } = useTranslation()
  const [why, setWhy] = useState<Why | null>(() => {
    if (!tap) return 'screen_away'
    const s = getSession()
    if (!s) return 'error'
    // administrators never get one tap (Q2): not even asked about
    return s.userDto.Policy?.IsAdministrator === true ? 'admin' : null
  })
  const [device, setDevice] = useState<QcDevice | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const approveRef = useRef<HTMLButtonElement>(null)
  // at home, once our server said yes: the code comes from the link
  const home = tap && device && why == null ? { code: tap.code, device } : null

  const asking = why == null
  useEffect(() => {
    const s = getSession()
    if (!tap || !s || !asking) return
    let live = true
    void checkOnce(s.api.authorizationHeader, tap.nonce).then((r) => {
      if (!live) return
      if (r === 'error') setWhy('error')
      else if (r.oneTap) setDevice(r.device)
      else setWhy(r.why)
    })
    return () => {
      live = false
    }
  }, [tap, asking])

  const atHome = home != null
  useEffect(() => {
    if (atHome) approveRef.current?.focus({ preventScroll: true })
    else if (why != null) field.current?.focus({ preventScroll: true })
  }, [atHome, why])

  const approve = async () => {
    const s = getSession()
    const typed = home ? home.code : code
    if (busy || !s || typed.length !== QC_CODE_LENGTH) return
    setBusy(true)
    setFailed(false)
    // an unknown or expired code, or no answer: said in words
    const ok = (await approveQuickConnect(s.api, s.user.id, typed)) === 'ok'
    setBusy(false)
    if (ok) {
      onApproved(home ? home.device : null)
      return
    }
    if (home) {
      setWhy('failed')
      return
    }
    // the digits stay, selected, so new ones replace them (as on the sign-in pop-up)
    setFailed(true)
    requestAnimationFrame(() => {
      field.current?.focus({ preventScroll: true })
      field.current?.select()
    })
  }

  if (tap && why == null && !device) {
    return (
      <div className={styles.checking} data-quick-connect-scan-checking>
        <CircularProgress size={28} label={t('loading')} />
      </div>
    )
  }
  return (
    <form
      className={styles.scan}
      onSubmit={(e) => {
        e.preventDefault()
        void approve()
      }}
      data-quick-connect-scan={home ? 'home' : why}
    >
      {home ? (
        <>
          <p className={styles.question}>
            {t('web_qc_tap_title_before')}{' '}
            {/* the label is page-language text from our server's closed list: isolated in the page's direction */}
            <bdi dir={i18n.dir(i18n.language)} className={styles.device} data-quick-connect-scan-device>
              {t('web_qc_popup_quoted', { text: qcDeviceLabel(t, home.device) })}
            </bdi>{' '}
            {t('web_qc_tap_title_after')}
          </p>
          <p className={styles.home}>
            <LineIcon name="check" size={18} strokeWidth={2.2} className={styles.homeCheck} />
            <span>{t('web_qc_popup_home')}</span>
          </p>
          <p className={styles.compare}>{t('web_qc_tap_compare')}</p>
          <QcCodeBoxes code={home.code} testId="quick-connect-scan-code" />
        </>
      ) : (
        <>
          <div className={styles.note} data-quick-connect-scan-note>
            <LineIcon name="info" size={18} strokeWidth={1.8} className={styles.noteIcon} />
            <p className={styles.noteText}>{t(WHY_TEXT[why ?? 'error'])}</p>
          </div>
          <QcCodeField
            ref={field}
            value={code}
            onChange={(v) => {
              setCode(v)
              setFailed(false)
            }}
            onSubmit={() => void approve()}
            label={t('web_qc_popup_code_label')}
            invalid={failed}
          />
          {failed && (
            <p className={styles.problem} role="alert" data-quick-connect-problem="failed">
              {t('web_quick_connect_failed')}
            </p>
          )}
        </>
      )}
      <WebButton
        kind="primary"
        size={48}
        fullWidth
        disabled={busy || (!home && code.length !== QC_CODE_LENGTH)}
        onClick={() => void approve()}
        ref={approveRef}
        data-quick-connect-scan-approve
      >
        {t('web_quick_connect_approve')}
      </WebButton>
      {/* at home, Not now leaves the code to be typed (nothing was signed in); while typing it leaves the page */}
      <WebButton kind="outline" size={48} fullWidth onClick={() => (home ? setWhy('not_now') : onLeave())} data-quick-connect-scan-not-now>
        {t('web_qc_tap_not_now')}
      </WebButton>
      <p className={styles.warning}>{t('web_qc_popup_warning')}</p>
    </form>
  )
}
