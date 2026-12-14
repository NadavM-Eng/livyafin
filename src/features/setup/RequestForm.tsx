// The form both requests share (ask for an account, ask for a new password): the name and "who are you" boxes, the field only bots fill, the problem line, Send and Back; each form brings its words, its own checks and its request.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { cleanName } from '../../api/account'
import type { RequestKind } from '../../api/signup'
import { nav } from '../../app/nav'
import { FormBanner } from '../../ui/inputs/FormBanner'
import { Field } from '../../ui/web/Field'
import f from '../../ui/inputs/formFields.module.css'
import { WebButton } from '../../ui/web/WebButton'
import { SetupCard } from './SetupCard'
import type { StoredRequest } from './signupStore'
import { useRequestSend, type RequestProof } from './useRequestSend'

/** The string key of each box's error, or null when it is fine. */
export type RequestErrors = { name: string | null; note: string | null }

export type RequestFormProps = {
  kind: RequestKind
  title: string
  body: string
  /** Labels and buttons in the page's language; only sign-up has hints. */
  words: { name: string; nameHint?: string; note: string; noteHint?: string; send: string; back: string }
  initialName?: string
  /** The box the cursor starts in, without scrolling the page. */
  focus?: 'name' | 'note'
  /** The form's own rules for the name and the note. */
  check: (name: string, note: string) => RequestErrors
  /** Gets the name as it is sent (NFC, trimmed) and the note trimmed. */
  submit: (name: string, note: string, proof: RequestProof) => Promise<{ ticket: string }>
  /** Kept with the request in this browser. */
  language: string | null
  onSent: (r: StoredRequest) => void
  onClosed: () => void
  /** Fields after the note (sign-up's email). */
  children?: ReactNode
}

export function RequestForm({ kind, title, body, words, initialName = '', focus, check, submit, language, onSent, onClosed, children }: RequestFormProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [name, setName] = useState(initialName)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<RequestErrors>({ name: null, note: null })
  const request = useRequestSend(onClosed)
  const nameRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const nameId = `${kind}-name`
  const noteId = `${kind}-who`
  const nameError = errors.name && t(errors.name)
  const noteError = errors.note && t(errors.note)

  useEffect(() => {
    const box = focus === 'note' ? noteRef.current : focus === 'name' ? nameRef.current : null
    box?.focus({ preventScroll: true })
  }, [focus])

  const send = async () => {
    if (request.sending) return
    const found = check(name, note)
    setErrors(found)
    request.clearBanner()
    if (found.name) return nameRef.current?.focus()
    if (found.note) return noteRef.current?.focus()
    const askedName = cleanName(name)
    await request.send(
      (proof) => submit(askedName, note.trim(), proof),
      (ticket) => ({ ticket, kind, askedName, language, sentAt: Date.now() }),
      onSent,
    )
  }

  return (
    <SetupCard wide title={title} body={body} data-signup-view={kind === 'signup' ? 'form' : 'reset-ask'}>
      <form
        className={f.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <Field id={nameId} label={words.name} error={nameError} help={words.nameHint}>
          {(wiring) => (
            <input
              {...wiring}
              ref={nameRef}
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              dir="auto"
              maxLength={64}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setErrors((x) => ({ ...x, name: null }))
              }}
            />
          )}
        </Field>
        <Field id={noteId} label={words.note} error={noteError} help={words.noteHint}>
          {(wiring) => (
            <textarea
              {...wiring}
              ref={noteRef}
              name="note"
              rows={3}
              dir="auto"
              maxLength={600}
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
                setErrors((x) => ({ ...x, note: null }))
              }}
            />
          )}
        </Field>
        {children}
        {/* for bots only: off screen (not display:none, which bots skip), hidden from assistive technology, out of the tab order, and not data-focusable so arrow keys never reach it (its label is never shown) */}
        <span className={f.honeypot} aria-hidden>
          <label>
            Website
            <input name="website" tabIndex={-1} autoComplete="off" value={request.website} onChange={(e) => request.setWebsite(e.target.value)} />
          </label>
        </span>
        {request.banner && <FormBanner data-signup-banner>{request.banner}</FormBanner>}
        <div className={f.actions}>
          <WebButton kind="primary" size={48} fullWidth disabled={request.sending} onClick={() => void send()} data-signup-send={kind === 'signup' || undefined} data-reset-send={kind === 'reset' || undefined} aria-busy={request.sending}>
            {request.sending ? t('web_signup_sending') : words.send}
          </WebButton>
          <WebButton kind="text" className={f.center} onClick={() => void navigate(nav.users())}>
            {words.back}
          </WebButton>
        </div>
      </form>
    </SetupCard>
  )
}
