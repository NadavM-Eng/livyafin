// A wrapping row of chips: either options with one chosen value (a radio group), or any chips given as children.
import type { ReactNode } from 'react'
import { Chip } from './Chip'
import styles from './ChipGroup.module.css'

export type ChipOption<T extends string> = { value: T; label: ReactNode; disabled?: boolean; lang?: string }

export type ChipGroupProps<T extends string> = {
  /** Accessible name of the group. */
  label: string
  options?: readonly ChipOption<T>[]
  value?: T
  onChange?: (value: T) => void
  children?: ReactNode
}

export function ChipGroup<T extends string>({ label, options, value, onChange, children }: ChipGroupProps<T>) {
  return (
    // options: one choice, so a radio group; any other chips: a plain group of toggles
    <div role={options ? 'radiogroup' : 'group'} aria-label={label} className={styles.group}>
      {options?.map((o) => (
        <Chip key={o.value} radio on={o.value === value} disabled={o.disabled} lang={o.lang} onClick={() => onChange?.(o.value)}>
          {o.label}
        </Chip>
      ))}
      {children}
    </div>
  )
}
