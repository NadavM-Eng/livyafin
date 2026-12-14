// The Quick Connect page from the menu or Settings: a plain explanation, the 6-digit code field (focused), the answer in words.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getSession } from '../../api/session'
import { TextInput } from '../../ui/web/TextInput'
import { WebButton } from '../../ui/web/WebButton'
import { approveQuickConnect } from './approveQuickConnect'
import styles from './QuickConnectApprove.module.css'

/** QuickConnectDialog.kt: only a trimmed 6-digit code is accepted ("Code must be 6 digits"). */
const isValidQuickConnectCode = (v: string) => /^\d{6}$/.test(v.trim())

export type QuickConnectApproveProps = {
  /** After a code was approved: the page says "Done" and leaves. */
  onApproved: () => void
}

/**
 * `POST /QuickConnect/Authorize` for the signed-in user. Web: the explanation says plainly what the code is for and
 * that it gives the other device full use of the account (owner); results show in place, not as toasts. The code is
 * always typed here, never filled in from a link (security review 7, Q11), and the same warning as the sign-in pop-up's
 * says that nobody will ever ask for it.
 */
export function QuickConnectApprove({ onApproved }: QuickConnectApproveProps) {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState<null | 'format' | 'failed'>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (busy) return
    if (!isValidQuickConnectCode(code)) {
      setProblem('format')
      return
    }
    const session = getSession()
    if (!session) return
    setProblem(null)
    setBusy(true)
    const answer = await approveQuickConnect(session.api, session.user.id, code.trim())
    setBusy(false)
    // approved: the page replaces this form at once, so the code goes with it; a caller that keeps the form on screen must clear it (security)
    if (answer === 'ok') onApproved()
    else setProblem('failed') // an unknown or expired code, or no answer: the same plain line
  }

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      data-quick-connect-approve
    >
      <p className={styles.intro}>{t('web_quick_connect_approve_intro')}</p>
      <TextInput
        width="full"
        value={code}
        onChange={(v) => {
          setCode(v)
          setProblem(null)
        }}
        onSubmit={() => void submit()}
        label={t('quick_connect_code')}
        name="quick-connect-code"
        inputMode="numeric"
        enterKeyHint="done"
        // the code is read off the screen in front of the person and typed, never suggested (security review 7, Q12)
        autoComplete="off"
        dir="ltr"
        invalid={problem !== null}
        autoFocus
      />
      {problem && (
        <p className={styles.error} role="alert" data-quick-connect-problem={problem}>
          {problem === 'format' ? t('quick_connect_code_error') : t('web_quick_connect_failed')}
        </p>
      )}
      <WebButton kind="primary" size={48} fullWidth disabled={busy} onClick={() => void submit()} data-quick-connect-submit>
        {t('web_quick_connect_approve')}
      </WebButton>
      <p className={styles.trust} data-quick-connect-warning>
        {t('web_qc_popup_warning')}
      </p>
    </form>
  )
}
