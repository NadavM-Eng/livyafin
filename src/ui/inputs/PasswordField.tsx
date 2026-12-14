// A labelled password box with a show/hide button, for choosing a new password (autocomplete new-password, so phones offer to save it).
import { useId, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../web/WebButton'
import { Field } from '../web/Field'
import { LineIcon } from '../web/LineIcon'

export type PasswordFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string | null
  error?: string | null
  name?: string
  ref?: Ref<HTMLInputElement>
  onEnter?: () => void
  /** `current-password` for the box that asks for the password in use. */
  autoComplete?: 'new-password' | 'current-password'
  /** The id of a notice outside the field that also describes the box (the sign-in panel's locked-account notice). */
  describedBy?: string
}

export function PasswordField({ label, value, onChange, hint, error, name = 'new-password', ref, onEnter, autoComplete = 'new-password', describedBy }: PasswordFieldProps) {
  const { t } = useTranslation()
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <Field id={id} label={label} error={error ?? null} help={hint ?? undefined}>
      {(wiring) => (
        <>
          <input
            {...wiring}
            ref={ref}
            name={name}
            type={shown ? 'text' : 'password'}
            autoComplete={autoComplete}
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
            value={value}
            aria-describedby={[wiring['aria-describedby'], describedBy].filter(Boolean).join(' ') || undefined}
            // every caller's Enter submits (sign in, save): the phone's key says Go
            enterKeyHint={onEnter ? 'go' : undefined}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onEnter) {
                e.preventDefault()
                onEnter()
              }
            }}
          />
          <WebButton
            kind="text"
            label={shown ? t('web_login_hide_password') : t('web_login_show_password')}
            aria-pressed={shown}
            onClick={() => {
              setShown((s) => !s)
              // back to the box, to go on typing; focus never scrolls the page
              document.getElementById(id)?.focus({ preventScroll: true })
            }}
            icon
          ><LineIcon name={shown ? 'eyeOff' : 'eye'} size={18} /></WebButton>
        </>
      )}
    </Field>
  )
}
