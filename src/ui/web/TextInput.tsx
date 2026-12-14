// The web kit's text field (design D: 40px, outlined, 4px corners), one line or a text area; `mono` for paths and keys; search fields get our own clear button once something is typed, and Escape clears them.
import clsx from 'clsx'
import { useRef, useState, type HTMLInputTypeAttribute, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { handleFieldExit } from './fieldExit'
import styles from './TextInput.module.css'
import { LineIcon } from './LineIcon'
import { useTipProps } from './tipProps'

export type TextInputProps = {
  value: string
  onChange: (value: string) => void
  /** Accessible name. */
  label: string
  /** Largest width in px (default 240), or 'full' for the parent's whole width. */
  width?: number | 'full'
  mono?: boolean
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
  readOnly?: boolean
  maxLength?: number
  /** Any input type; `password` gets the eye that shows what was typed. */
  type?: HTMLInputTypeAttribute
  autoComplete?: string
  inputMode?: 'text' | 'search' | 'url' | 'email' | 'numeric' | 'decimal' | 'tel' | 'none'
  enterKeyHint?: 'search' | 'done' | 'go' | 'next' | 'send' | 'enter'
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'
  /** Off by default (names, paths, keys); on for prose. */
  spellCheck?: boolean
  /** Fixed direction (a URL, a code); by default what was typed takes its own. */
  dir?: 'ltr' | 'rtl' | 'auto'
  /** Enter in a one-line field. */
  onSubmit?: (value: string) => void
  /** A text area of this many lines (an overview), in place of one line. */
  rows?: number
  /** The input itself, for a page that moves focus to it. */
  ref?: Ref<HTMLInputElement>
  autoFocus?: boolean
  className?: string
  name?: string
  id?: string
  /** A clear button at the end while there is text (K-Controls "search · typing"); on by default for name="search". */
  clearable?: boolean
  /** A quiet unit inside the field at its end ("px"), as the number field has. */
  unit?: string
  [key: `data-${string}`]: string | number | boolean | undefined
}

export function TextInput({
  value,
  onChange,
  label,
  width = 240,
  mono,
  placeholder,
  invalid,
  disabled,
  readOnly,
  maxLength,
  type = 'text',
  autoComplete = 'off',
  inputMode,
  enterKeyHint,
  autoCapitalize,
  spellCheck = false,
  dir,
  onSubmit,
  rows,
  ref: outerRef,
  autoFocus,
  className,
  name,
  id,
  clearable = name === 'search',
  unit,
  ...rest
}: TextInputProps) {
  const { t } = useTranslation()
  const ref = useRef<HTMLInputElement>(null)
  // a password field has an eye button that shows what was typed (board S-Overview-Users)
  const password = type === 'password'
  const [shown, setShown] = useState(false)
  const eyeTip = useTipProps(t(shown ? 'web_login_hide_password' : 'web_login_show_password'))
  const wrapped = clearable || password || !!unit
  const data = Object.fromEntries(Object.entries(rest).filter(([k]) => k.startsWith('data-')))
  const size = { width: width === 'full' ? '100%' : width, maxWidth: '100%' }
  const common = {
    ...data,
    id,
    value,
    'aria-label': label,
    'aria-invalid': invalid || undefined,
    placeholder,
    disabled,
    readOnly,
    maxLength,
    autoComplete,
    autoFocus,
    autoCapitalize,
    name,
    spellCheck,
    // iOS: no corrections where spell-check is off (addresses, codes)
    autoCorrect: spellCheck ? undefined : 'off',
    // what was typed takes its own direction; an empty field keeps the page's, so its placeholder sits by the search icon (audit F24)
    dir: dir ?? (value ? 'auto' : undefined),
    'data-focusable': true,
    className: clsx(styles.input, mono && styles.mono, rows && styles.area, wrapped && styles.withClear, className),
    style: wrapped ? undefined : size,
  } as const
  const input =
    rows != null ? (
      <textarea {...common} rows={rows} onChange={(e) => onChange(e.target.value)} />
    ) : (
      <input
        {...common}
        ref={(el) => {
          ref.current = el
          if (typeof outerRef === 'function') outerRef(el)
          else if (outerRef) outerRef.current = el
        }}
        type={password && shown ? 'text' : type}
        inputMode={inputMode}
        enterKeyHint={enterKeyHint}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onSubmit) {
            e.preventDefault()
            onSubmit(value)
            return
          }
          // Escape clears a search before it closes anything around it
          if (e.key === 'Escape' && clearable && value && !readOnly) {
            e.preventDefault()
            e.stopPropagation()
            onChange('')
            return
          }
          handleFieldExit(e, 'text')
        }}
      />
    )
  if (!wrapped) return input
  return (
    <span className={styles.clearWrap} style={size}>
      {input}
      {password && (
        <button
          type="button"
          className={styles.clear}
          aria-label={t(shown ? 'web_login_hide_password' : 'web_login_show_password')}
          aria-pressed={shown}
          {...eyeTip}
          onClick={() => setShown((v) => !v)}
          disabled={disabled}
          data-admin-reveal-password
        >
          <LineIcon name={shown ? 'eyeOff' : 'eye'} size={16} />
        </button>
      )}
      {unit && (
        <span className={styles.unit} aria-hidden="true">
          {unit}
        </span>
      )}
      {clearable && value !== '' && !disabled && !readOnly && (
        <button
          type="button"
          className={styles.clear}
          aria-label={t('web_admin_kit_clear_text')}
          onClick={() => {
            onChange('')
            ref.current?.focus()
          }}
          data-focusable
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </button>
      )}
    </span>
  )
}
