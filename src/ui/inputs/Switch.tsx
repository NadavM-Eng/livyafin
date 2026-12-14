// The app's one on/off switch (web kit, web-kit.md): every switch draws through it, standalone or inside a row that is the control.
import clsx from 'clsx'
import { LineIcon } from '../web/LineIcon'
import styles from './Switch.module.css'

export type SwitchProps = {
  checked: boolean
  onChange?: (checked: boolean) => void
  label?: string
  disabled?: boolean
  /** Draw only (no focus/click), for use inside a focusable row. */
  presentational?: boolean
  className?: string
}

/**
 * A 36 × 20 track with 4px corners and a 14 × 14 square thumb that keeps its size: off is a grey track with the
 * thumb at the start; on is the primary track with the thumb at the end and a ✓ in the free half. Disabled stays
 * focusable (aria-disabled). Web: replaces the TV switch (40 × 24 with a thumb that grows), whose purple off
 * state read as "on" (owner, the one web look).
 */
export function Switch({ checked, onChange, label, disabled, presentational, className }: SwitchProps) {
  const cls = clsx(styles.switch, checked && styles.on, disabled && styles.disabled, className)
  const visual = (
    <>
      <LineIcon name="check" size={12} strokeWidth={3} className={styles.tick} />
      <span className={styles.thumb} />
    </>
  )
  if (presentational) {
    return (
      <span className={cls} aria-hidden>
        {visual}
      </span>
    )
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-focusable
      className={clsx(cls, styles.interactive)}
      onClick={() => !disabled && onChange?.(!checked)}
    >
      {visual}
    </button>
  )
}
