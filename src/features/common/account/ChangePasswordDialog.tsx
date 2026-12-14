// "Change password" / "Set a password" (an account with none asks for no current one; on Jellyfin 12, which does not say, the current one may be left empty): the new one twice, never empty; the field stays filled when Jellyfin says the current one is wrong.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { accountFailure, applyHasPassword, changeOwnPassword, ownPasswordState, passwordProblem } from '../../../api/account'
import { useSession } from '../../../api/session'
import { refreshSeerr } from '../../../api/seerr'
import { toast } from '../../../app/toast'
import { PasswordField } from '../../../ui/inputs/PasswordField'
import styles from './AccountDialog.module.css'
import { AccountDialog } from './AccountDialog'

export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const session = useSession()
  // 'unknown' (Jellyfin 12): the current-password box shows, and left empty sends none, which works only for an
  // account without a password; Jellyfin refuses anything else as a wrong password (security review 14)
  const state = ownPasswordState(session?.userDto, session?.server.version)
  const askCurrent = state !== 'none'
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [currentError, setCurrentError] = useState<string | null>(null)
  const [nextError, setNextError] = useState<string | null>(null)
  const [againError, setAgainError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!session) return null

  const save = async () => {
    setError(null)
    setCurrentError(null)
    const p = passwordProblem(next, again)
    setNextError(p === 'empty' ? t('web_account_pw_empty') : null)
    setAgainError(p === 'mismatch' ? t('web_signup_err_mismatch') : null)
    if (state === 'set' && !current) return setCurrentError(t('web_account_pw_empty'))
    if (p) return
    // what is sent: nothing for an account known to have none, or for a box left empty on 12
    const sent = askCurrent && current ? current : null
    setBusy(true)
    try {
      await changeOwnPassword(session.api, session.user.id, sent, next)
      applyHasPassword(session.user.id)
      // Request content asks again: the account may now act there
      void refreshSeerr()
      toast(t(sent === null ? 'web_account_pw_set' : 'web_account_pw_changed'))
      onClose()
    } catch (e) {
      if (accountFailure(e, 'password') === 'wrong-password' && askCurrent) setCurrentError(t(sent === null ? 'web_account_pw_current_needed' : 'web_request_connect_wrong_password'))
      else setError(t('web_signup_finish_failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountDialog
      kind="password"
      title={t(state === 'none' ? 'web_set_password' : 'web_change_password')}
      saveLabel={t('save')}
      busy={busy}
      error={error}
      onSave={() => void save()}
      onClose={onClose}
    >
      {/* for password managers: the account the password belongs to */}
      <input type="text" name="username" autoComplete="username" value={session.user.name ?? ''} readOnly hidden />
      {askCurrent && (
        <PasswordField
          name="current-password"
          autoComplete="current-password"
          label={t('web_account_pw_current')}
          value={current}
          hint={state === 'unknown' ? t('web_account_pw_current_optional') : null}
          error={currentError}
          onChange={(v) => {
            setCurrent(v)
            setCurrentError(null)
          }}
        />
      )}
      <PasswordField
        label={t('web_signup_password')}
        value={next}
        error={nextError}
        onChange={(v) => {
          setNext(v)
          setNextError(null)
          setAgainError(null)
        }}
      />
      <PasswordField
        name="new-password-again"
        label={t('web_signup_password2')}
        value={again}
        error={againError}
        onEnter={() => void save()}
        onChange={(v) => {
          setAgain(v)
          setAgainError(null)
        }}
      />
      <p className={styles.note}>{t('web_account_pw_other_devices')}</p>
    </AccountDialog>
  )
}
