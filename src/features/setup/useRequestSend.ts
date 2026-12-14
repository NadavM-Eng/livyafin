// Sending a sign-up or reset request: holds the field only bots fill, waits for the bot check, keeps the request in this browser, and turns a refusal into the form's banner (sign-ups or resets closed meanwhile: onClosed).
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isSignupError } from '../../api/signup'
import { useBotCheck, type BotProof } from './botCheck'
import { storeRequest, type StoredRequest } from './signupStore'
import { limitMessage } from './signupView'

/** The bot check's proof and the hidden field, as both requests send them. */
export type RequestProof = BotProof & { website: string }

export function useRequestSend(onClosed: () => void) {
  const { t, i18n } = useTranslation()
  const [banner, setBanner] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  // the hidden field of RequestForm: a person never fills it
  const [website, setWebsite] = useState('')
  const bot = useBotCheck()

  /** `submit` gets the bot-check proof and the hidden field (it waits quietly for the puzzle, started when the form opened, and the minimum fill time). */
  async function send(submit: (proof: RequestProof) => Promise<{ ticket: string }>, request: (ticket: string) => StoredRequest, onSent: (r: StoredRequest) => void) {
    setSending(true)
    try {
      // a bot that filled the hidden field gets the normal answer from the server; it needs no proof of work
      const { ticket } = await bot.send(({ altcha, elapsedMs }) => submit({ altcha: website ? '' : altcha, elapsedMs, website }))
      const stored = request(ticket)
      storeRequest(stored)
      onSent(stored)
    } catch (e) {
      if (isSignupError(e, 'closed')) onClosed()
      else if (isSignupError(e, 'rate_limited')) setBanner(limitMessage(t, e.retryAfterS, i18n.language))
      else if (isSignupError(e, 'cap_reached')) setBanner(t('web_signup_full'))
      else if (isSignupError(e, 'bot_check_failed')) setBanner(t('web_signup_err_bot'))
      else if (isSignupError(e, 'invalid')) setBanner(t('web_signup_err_invalid'))
      else setBanner(t('web_signup_err_network'))
    } finally {
      setSending(false)
    }
  }
  return { banner, clearBanner: () => setBanner(null), sending, send, website, setWebsite }
}
