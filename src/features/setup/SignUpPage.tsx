// /signup and /signup/finish#t=…: the person's side of sign-up. Closed, the form, or the request this browser is waiting on; a set-up link's ticket leaves the address at once.
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router'
import { onOtherServer } from '../../api/config'
import { signupAvailable } from '../../api/signup'
import { LoadingScreen } from '../../app/LoadingScreen'
import { nav } from '../../app/nav'
import { CircularProgress, ErrorMessage } from '../../ui'
import { WebButton } from '../../ui/web/WebButton'
import f from '../../ui/inputs/formFields.module.css'
import { RequestFlow } from './RequestFlow'
import { SetupCard } from './SetupCard'
import styles from './SignUpPage.module.css'
import { SignUpForm } from './SignUpForm'
import { serverLabel } from './setupHelpers'
import { readStoredRequest, storeRequest, takeTicketFromAddress, type StoredRequest } from './signupStore'
import { SIGNUP_INFO_KEY, useSignupInfo } from './useSignupQueries'
import { useSetupServer } from './useSetupServer'
import { Wordmark } from './Wordmark'

/** The stored request, after taking a set-up link's ticket out of the address (runs before anything else renders). */
function initialRequest(): StoredRequest | null {
  const existing = readStoredRequest()
  const ticket = takeTicketFromAddress()
  if (!ticket) return existing
  if (existing?.ticket === ticket) return existing
  const fromLink: StoredRequest = { ticket, kind: existing?.kind ?? 'signup', askedName: '', language: null, sentAt: null }
  storeRequest(fromLink)
  return fromLink
}

export default function SignUpPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [stored, setStored] = useState<StoredRequest | null>(initialRequest)
  const { server, presetPending } = useSetupServer()
  const info = useSignupInfo()

  if (presetPending) return <LoadingScreen />
  // Finishing signs in to a server: the one the site is locked to, or the one picked on this device. The request and its
  // new password belong to the site's own server, so on another one the person goes back to it first.
  if (!server || onOtherServer()) return <Navigate to={nav.servers(nav.signup())} replace />
  const serverName = serverLabel(server)

  const closed = (
    <SetupCard icon="lock" tone="muted" title={t('web_signup_closed_title')} data-signup-view="closed">
      <WebButton kind="text" className={styles.start} onClick={() => void navigate(nav.users())}>
        {t('web_signup_back')}
      </WebButton>
    </SetupCard>
  )

  let content
  if (stored) {
    content = <RequestFlow server={server} stored={stored} serverName={serverName} onCleared={() => setStored(null)} />
  } else if (!signupAvailable()) {
    content = closed
  } else if (info.isPending) {
    content = (
      <div className={styles.loading}>
        <CircularProgress size={40} label={t('loading')} />
      </div>
    )
  } else if (info.isError) {
    content = (
      <div className={f.actions}>
        <ErrorMessage title={t('web_error_title')} message={t('web_signup_err_network')} />
        <WebButton kind="default" onClick={() => void info.refetch()}>{t('retry')}</WebButton>
      </div>
    )
  } else if (!info.data.open) {
    content = closed
  } else {
    content = (
      <SignUpForm
        info={info.data}
        serverName={serverName}
        onSent={setStored}
        onClosed={() => void queryClient.invalidateQueries({ queryKey: SIGNUP_INFO_KEY })}
      />
    )
  }

  return (
    <div className={styles.page} data-signup-page>
      <Wordmark />
      <div className={styles.column}>{content}</div>
    </div>
  )
}
