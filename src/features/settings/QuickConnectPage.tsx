// /quick-connect: approve the code another phone or computer shows; the drawer's "Quick Connect" item and Settings › Profile › Quick Connect open it with the code field focused (owner decision: accessibility first), and after a QR scan it is one screen with the code filled in at home (option E) or typed; after an approval it says "Done" and leaves.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import type { QcDevice } from '../../api/qcPopup/types'
import { clearBackdrop } from '../../app/backdrop'
import { nav } from '../../app/nav'
import { isolateIn, leaveAfterApproval, QC_DONE_MS } from './leaveQuickConnect'
import { qcDeviceLabel, qcPausedUntil } from '../../api/qcPopup/qcPopupText'
import { QuickConnectApprove } from './QuickConnectApprove'
import { capturedQuickConnectTap, forgetQuickConnectTap } from '../../api/qcPopup/quickConnectLink'
import styles from './QuickConnectPage.module.css'
import { QuickConnectAfterScan } from './QuickConnectAfterScan'
import { useQcPausedUntil } from './useQcRequests'
import { LineIcon } from '../../ui/web/LineIcon'

export default function QuickConnectPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  // after two Not me answers in a day the pop-ups pause (security review 4, Q10): said quietly here, where codes still work
  const pausedUntil = useQcPausedUntil()
  // a one-tap link, taken out of the address at start-up (security review 8, T3); read once, then forgotten
  const [scan] = useState(capturedQuickConnectTap)
  // approved: the device (from our server's label, when the QR said which), or null for a typed code
  const [done, setDone] = useState<{ device: QcDevice | null } | null>(null)
  useEffect(() => forgetQuickConnectTap(), [])
  // no picture of its own: the previous page's backdrop must not stay behind the card
  useEffect(() => clearBackdrop(), [])
  // Nothing else is read from the address: without our server's yes, the code is typed from the device in front of the
  // person (security review 7, Q11); any fragment is dropped unread.
  useEffect(() => {
    if (location.hash) void navigate(nav.quickConnect(), { replace: true, preventScrollReset: true })
  }, [location.hash, navigate])
  // Owner: the phone has nothing left to do once the other device is in. "Done" for about 1.5 s, then away from here.
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => leaveAfterApproval(() => void navigate(nav.home(), { replace: true })), QC_DONE_MS)
    return () => clearTimeout(timer)
  }, [done, navigate])

  let body
  if (done) {
    // designer, board QC-Scan C: a check and the words, then the phone leaves (owner)
    body = (
      <div className={styles.done} role="status" data-quick-connect-done>
        <LineIcon name="check" size={32} strokeWidth={2.2} className={styles.doneCheck} />
        <p className={styles.doneText}>
          {done.device
            ? t('web_qc_done', { device: isolateIn(i18n.dir(i18n.language), t('web_qc_popup_quoted', { text: qcDeviceLabel(t, done.device) })) })
            : t('web_qc_done_unknown')}
        </p>
      </div>
    )
  } else if (scan) {
    // after a scan: one screen, the code filled in at home or typed (owner; designer, board QC-Scan)
    body = (
      <QuickConnectAfterScan
        tap={scan.kind === 'tap' ? scan : null}
        onApproved={(device) => setDone({ device })}
        onLeave={() => void navigate(nav.home(), { replace: true })}
      />
    )
  } else {
    body = <QuickConnectApprove onApproved={() => setDone({ device: null })} />
  }
  return (
    <div className={styles.page} data-quick-connect-page>
      <section className={styles.card}>
        <h1 className={styles.title}>{t('quick_connect')}</h1>
        {pausedUntil != null && !done && (
          <p className={styles.paused} data-qc-paused>
            {t('web_qc_popup_paused', { time: qcPausedUntil(pausedUntil, i18n.language) })}
          </p>
        )}
        {body}
      </section>
    </div>
  )
}
