// A wrapping list of labelled checkboxes that edits a set of chosen values.
import clsx from 'clsx'
import { CheckInput } from './CheckInput'
import { toggleValue } from './listOps'
import styles from './CheckList.module.css'

/** `detail` is a quieter second part of the label (a device's app); with it the label is drawn in medium weight. */
export type CheckItem = { value: string; label: string; detail?: string; disabled?: boolean }

export type CheckListProps = {
  items: readonly CheckItem[]
  /** The chosen values. */
  value: readonly string[]
  onChange: (value: string[]) => void
  /** Accessible name of the group. */
  label: string
  /** One per line instead of side by side. */
  column?: boolean
  className?: string
}

export function CheckList({ items, value, onChange, label, column, className }: CheckListProps) {
  return (
    <div role="group" aria-label={label} className={clsx(styles.list, column && styles.column, className)}>
      {items.map((item) => (
        <label key={item.value} className={styles.item}>
          <CheckInput checked={value.includes(item.value)} disabled={item.disabled} onChange={(on) => onChange(toggleValue(value, item.value, on))} />
          <span className={styles.text}>
            {item.detail ? (
              <>
                <span className={styles.strong} dir="auto">
                  {item.label}
                </span>
                <span className={styles.detail} dir="auto">
                  {item.detail}
                </span>
              </>
            ) : (
              item.label
            )}
          </span>
        </label>
      ))}
    </div>
  )
}
