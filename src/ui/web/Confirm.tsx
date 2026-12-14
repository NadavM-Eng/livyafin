// The app's one confirmation (web kit; the admin sheet K-Dialogs): what will happen in a sentence, quiet Cancel and the action. A plain one starts on the action, so Enter confirms; a danger one has the red warning icon and a filled red button, starts on Cancel, and when data is lost asks for the name to be typed (the button waits until it matches).
import { useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from './WebButton'
import { WebDialog, type WebDialogIcon } from './WebDialog'
import styles from './Confirm.module.css'
import { TextInput } from './TextInput'

export interface ConfirmProps {
  open: boolean
  title: string
  body?: ReactNode
  /** Default "Cancel". */
  cancelLabel?: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
  tone?: 'default' | 'danger'
  /** The confirm button stays disabled until `phrase` is typed; `label` is the field's label (the phrase in it is shown bold). */
  typedConfirm?: { phrase: string; label: string; placeholder?: string }
  /** The action runs: the button shows it, nothing closes the dialog. */
  busy?: boolean
  icon?: WebDialogIcon
  /** More content under the sentence (a list of what stops, a field). */
  children?: ReactNode
  marker?: string
}

const matches = (typed: string, phrase: string) => typed.trim().toLowerCase() === phrase.trim().toLowerCase()

function Label({ text, phrase }: { text: string; phrase: string }) {
  const at = phrase ? text.indexOf(phrase) : -1
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <strong>{phrase}</strong>
      {text.slice(at + phrase.length)}
    </>
  )
}

export function Confirm(props: ConfirmProps) {
  return props.open ? <ConfirmBody {...props} /> : null
}

function ConfirmBody({ open, title, body, cancelLabel, confirmLabel, onCancel, onConfirm, tone = 'default', typedConfirm, busy, icon, children, marker }: ConfirmProps) {
  const { t } = useTranslation()
  const [typed, setTyped] = useState('')
  const fieldId = useId()
  // its own buttons, never another dialog's that happens to be open too
  const cancelRef = useRef<HTMLElement>(null)
  const okRef = useRef<HTMLElement>(null)
  const danger = tone === 'danger'
  const ready = !typedConfirm || matches(typed, typedConfirm.phrase)
  return (
    <WebDialog
      open={open}
      onClose={onCancel}
      title={title}
      icon={icon ?? (danger ? 'danger' : undefined)}
      busy={busy}
      marker={marker ?? 'admin-confirm'}
      // a plain confirm starts on its action (Enter confirms); a danger one on Cancel, or on the name field when one must be typed
      initialFocus={typedConfirm ? undefined : () => (danger ? cancelRef : okRef).current}
      buttons={
        <>
          <WebButton kind="text" onClick={onCancel} disabled={busy} ref={cancelRef} data-admin-confirm-cancel>
            {cancelLabel ?? t('web_admin_kit_cancel')}
          </WebButton>
          <WebButton kind={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={!ready || busy} loading={busy} ref={okRef} data-admin-confirm-ok>
            {confirmLabel}
          </WebButton>
        </>
      }
    >
      {body != null && body !== '' && (
        // the page's direction: a sentence that starts with a Latin name stays a Hebrew sentence (audit F22)
        <p className={styles.body}>{body}</p>
      )}
      {children}
      {typedConfirm && (
        // a form, so Enter in the field confirms once the name matches (and does nothing before)
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (ready && !busy) onConfirm()
          }}
        >
          <label className={styles.typed} htmlFor={fieldId}>
            <span className={styles.typedLabel}>
              <Label text={typedConfirm.label} phrase={typedConfirm.phrase} />
            </span>
            <TextInput
              id={fieldId}
              label={typedConfirm.label}
              value={typed}
              onChange={setTyped}
              placeholder={typedConfirm.placeholder ?? typedConfirm.phrase}
              width="full"
              data-admin-confirm-typed
            />
          </label>
        </form>
      )}
    </WebDialog>
  )
}
