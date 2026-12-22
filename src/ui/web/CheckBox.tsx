// One checkbox of the web kit (K-Controls) with its label, and the "mixed" state (some chosen) that an "All …" box shows: CheckInput's drawn box inside a label.
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { CheckInput } from './CheckInput'
import styles from './CheckList.module.css'

export type CheckBoxProps = {
  checked: boolean
  mixed?: boolean
  onChange: (checked: boolean) => void
  /** The label; a small mark may come first (the calendar's release-type dots). */
  children: ReactNode
  disabled?: boolean
  /** Why the box is as it is (a disabled one, say): the app's tooltip. */
  tip?: string
  className?: string
  marker?: string
  /** Markers for tests and the code map, on the checkbox itself. */
  [key: `data-${string}`]: string | number | boolean | undefined
}

export function CheckBox({ checked, mixed = false, onChange, children, disabled, tip, className, marker, ...rest }: CheckBoxProps) {
  return (
    <label className={clsx(styles.item, className)} data-tip={tip}>
      <CheckInput {...rest} checked={checked} mixed={mixed} onChange={onChange} disabled={disabled} description={tip} data-admin-check={marker} />
      <span className={styles.text}>{children}</span>
    </label>
  )
}
