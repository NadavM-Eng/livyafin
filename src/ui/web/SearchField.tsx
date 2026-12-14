// The web kit's search field (admin lists, Request content): the magnifier inside it at the start, the clear button once something is typed, and Escape to clear.
import clsx from 'clsx'
import type { Ref } from 'react'
import { LineIcon } from './LineIcon'
import styles from './SearchField.module.css'
import { TextInput } from './TextInput'

export function SearchField({
  value,
  onChange,
  label,
  placeholder = label,
  width,
  wide = false,
  className,
  inputRef,
  onSubmit,
  ...rest
}: {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder?: string
  /** The field's own largest width (TextInput's). */
  width: number
  /** The Users list's longer box (220 to 280 instead of 200 to 220). */
  wide?: boolean
  /** The page's own size for the box (Request content's long one). */
  className?: string
  /** The input itself, for a page that moves focus to it. */
  inputRef?: Ref<HTMLInputElement>
  /** Enter: search now (a list that waits for the whole word). */
  onSubmit?: (value: string) => void
  /** Markers for the box around the input. */
  [key: `data-${string}`]: string | number | boolean | undefined
}) {
  return (
    <span {...rest} className={clsx(styles.search, className)} data-wide={wide || undefined}>
      <LineIcon name="search" className={styles.icon} />
      <TextInput ref={inputRef} onSubmit={onSubmit} enterKeyHint="search" value={value} onChange={onChange} label={label} placeholder={placeholder} width={width} className={styles.input} name="search" />
    </span>
  )
}
