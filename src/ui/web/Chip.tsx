// A chip (K-Tables: 36px, 4px corners, a tick when on): a filter that stays pressed, or one choice of a single-choice group; `on` marks the chosen one.
import clsx from 'clsx'
import type { ReactNode } from 'react'
import styles from './Chip.module.css'

export type ChipProps = {
  children: ReactNode
  on?: boolean
  onClick?: () => void
  /** Stays focusable (aria-disabled) and does nothing, drawn at 38%. */
  disabled?: boolean
  /** One choice of a single-choice group (ChipGroup's options): a radio, checked when `on`; otherwise a toggle (pressed). */
  radio?: boolean
  /** The language of the label (a language's own name, for screen readers). */
  lang?: string
  className?: string
}

export function Chip({ children, on, onClick, disabled, radio, lang, className }: ChipProps) {
  return (
    <button
      type="button"
      className={clsx(styles.chip, on && styles.on, className)}
      role={radio ? 'radio' : undefined}
      aria-checked={radio ? (on ?? false) : undefined}
      aria-pressed={radio ? undefined : (on ?? false)}
      aria-disabled={disabled || undefined}
      lang={lang}
      data-focusable
      onClick={disabled ? undefined : onClick}
    >
      {on && (
        <svg className={styles.tick} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      )}
      {children}
    </button>
  )
}
