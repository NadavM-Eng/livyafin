import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { refreshSeerr, useSeerrSession } from '../../api/seerr'
import { nav } from '../../app/nav'
import { Button, LoadingPage } from '../../ui'
import { useMaySetPassword } from '../common/requests/useMaySetPassword'
import { SetPasswordAction } from '../common/requests/SetPasswordAction'
import styles from './SeerrGate.module.css'

/**
 * Renders Discover content only while the person's Seerr account answers. Otherwise explains why (upstream hides
 * Discover entirely; the web keeps the page reachable so it can say what to do), with the way on: try again, ask for
 * access on the Request content page, or set a password.
 */
export function SeerrGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const seerr = useSeerrSession()
  const maySetPassword = useMaySetPassword()
  const navigate = useNavigate()

  if (seerr.status === 'linked') return <>{children}</>
  if (seerr.status === 'checking') return <LoadingPage delayMs={300} label={t('loading')} />

  let message: string
  let action: ReactNode = null
  switch (seerr.status) {
    case 'unavailable':
      message = seerr.error ? t('web_seerr_unreachable') : t('web_seerr_unavailable')
      action = seerr.error ? <Button onClick={() => void refreshSeerr()}>{t('retry')}</Button> : null
      break
    case 'error':
      message = `${t('voice_error_server')}: ${seerr.error ?? ''}`
      action = <Button onClick={() => void refreshSeerr()}>{t('retry')}</Button>
      break
    // nobody signs in to Seerr; asking for access lives on the Request content page
    case 'noAccount':
      message = t('web_seerr_no_account')
      action = <Button onClick={() => void navigate(nav.requests())}>{t('web_seerr_open_requests')}</Button>
      break
    case 'notEligible':
      message = t(maySetPassword ? 'web_request_access_not_eligible_body_pw' : 'web_request_access_not_eligible_body')
      action = <SetPasswordAction style="ui" />
      break
  }
  return (
    <div className={styles.root}>
      <h1 className={styles.title}>{t('discover')}</h1>
      <p className={styles.message}>{message}</p>
      {action}
    </div>
  )
}
