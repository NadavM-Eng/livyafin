// "Ask for a new password" (boards FP-Ask, FP-Phone-Ask): the name, who you are and how they can reach you, and a note that this device's name is sent too; the bot check runs from the moment it opens.
import { useTranslation } from 'react-i18next'
import { isValidResetName, signupApi, type SignupInfo } from '../../api/signup'
import { deviceNameFromUserAgent, getDeviceId } from '../../api/session'
import { isolate } from '../../lib/bidi'
import { RequestForm } from './RequestForm'
import type { StoredRequest } from './signupStore'
import { noteProblem } from './signupView'

export type ResetAskFormProps = {
  info: SignupInfo
  initialName: string
  serverName: string
  onSent: (r: StoredRequest) => void
  /** The server says resets closed meanwhile. */
  onClosed: () => void
}

export function ResetAskForm({ info, initialName, serverName, onSent, onClosed }: ResetAskFormProps) {
  const { t, i18n } = useTranslation()
  const device = typeof navigator === 'undefined' ? '' : deviceNameFromUserAgent(navigator.userAgent)
  const language = info.languages.includes(i18n.language) ? i18n.language : (info.languages[0] ?? 'en')

  return (
    <RequestForm
      kind="reset"
      title={t('web_reset_ask')}
      body={t('web_reset_ask_intro', { server: isolate(serverName) })}
      words={{ name: t('web_reset_name'), note: t('web_reset_who'), send: t('web_reset_send'), back: t('web_reset_back') }}
      initialName={initialName}
      // the name usually comes from the circle: start in the note
      focus={initialName ? 'note' : 'name'}
      check={(name, note) => ({ name: isValidResetName(name) ? null : 'web_reset_err_name', note: noteProblem(note) ? 'web_reset_err_who' : null })}
      // The answer is the same whether the account exists or not (security review 1, requirement 5).
      submit={(username, note, { altcha, elapsedMs, website }) =>
        signupApi.requestReset({ username, language, note, deviceId: getDeviceId(), deviceName: device || null, altcha, website, elapsedMs })
      }
      language={null}
      onSent={onSent}
      onClosed={onClosed}
    />
  )
}
