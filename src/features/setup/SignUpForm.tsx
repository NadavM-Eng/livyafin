// "Ask for an account" (boards SU-Form, SU-Form-Errors, SU-Phone-Form): the name to sign in with, "Who are you?", the email only when the owner switches it on; the bot check runs from the moment it opens.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NAME_PROBLEM_KEY } from '../../api/account'
import { signupApi, type SignupInfo } from '../../api/signup'
import { getDeviceId } from '../../api/session'
import { isolate } from '../../lib/bidi'
import { Field } from '../../ui/web/Field'
import { RequestForm } from './RequestForm'
import type { StoredRequest } from './signupStore'
import { checkSignupForm } from './signupView'

export type SignUpFormProps = {
  info: SignupInfo
  serverName: string
  onSent: (r: StoredRequest) => void
  /** The server says sign-ups closed meanwhile. */
  onClosed: () => void
}

export function SignUpForm({ info, serverName, onSent, onClosed }: SignUpFormProps) {
  const { t, i18n } = useTranslation()
  const [email, setEmail] = useState('')
  // the request's language is the page's (designer: one control, the switch in the top row; no second setting)
  const pageLanguage = i18n.language.split('-')[0]
  const language = info.languages.includes(pageLanguage) ? pageLanguage : (info.languages[0] ?? 'en')

  return (
    <RequestForm
      kind="signup"
      title={t('web_signup_title')}
      body={t('web_signup_intro', { server: isolate(serverName) })}
      words={{ name: t('web_signup_username'), nameHint: t('web_signup_username_hint'), note: t('web_signup_who'), noteHint: t('web_signup_who_hint'), send: t('web_signup_send'), back: t('web_signup_back') }}
      check={(username, note) => {
        const found = checkSignupForm({ username, note })
        return {
          name: found.username ? NAME_PROBLEM_KEY[found.username] : null,
          note: found.note === 'missing' ? 'web_signup_err_who' : found.note === 'long' ? 'web_signup_err_who_long' : null,
        }
      }}
      submit={(username, note, { altcha, elapsedMs, website }) =>
        signupApi.submit({
          username,
          language,
          note,
          email: info.askEmail ? email.trim() || null : null,
          altcha,
          website,
          elapsedMs,
          // a repeat from this browser for the same name replaces its own pending request (owner)
          deviceId: getDeviceId(),
        })
      }
      language={language}
      onSent={onSent}
      onClosed={onClosed}
    >
      {info.askEmail && (
        <Field id="signup-email" label={info.requireEmail ? t('web_signup_email_required') : t('web_signup_email')} error={null} help={t('web_signup_email_hint')}>
          {(wiring) => <input {...wiring} name="email" type="email" autoComplete="email" dir="ltr" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
      )}
    </RequestForm>
  )
}
