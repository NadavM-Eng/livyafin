// One setting: label and help on the start side, its control on the end side; or a link row that opens something.
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import styles from './SettingRow.module.css'

export type SettingRowProps = {
  label: ReactNode
  help?: ReactNode
  /** The control or controls; several go on one line at one height. */
  children?: ReactNode
  /** A row that only opens something: a router link with a chevron at the end. */
  to?: string
  /** Shows the small "Saved" note after a short page saved this row. */
  saved?: boolean
  /** `label` (default) makes a click on the text reach the single control; `div` for a row with several buttons. */
  as?: 'label' | 'div'
  className?: string
}

export function SettingRow({ label, help, children, to, saved, as = 'label', className }: SettingRowProps) {
  const { t } = useTranslation()
  const text = (
    <span className={styles.text}>
      <span className={styles.label}>{label}</span>
      {help && <span className={styles.help}>{help}</span>}
    </span>
  )
  if (to != null) {
    return (
      <Link to={to} className={clsx(styles.row, styles.link, className)} data-focusable>
        {text}
        {children}
        <span className={styles.chevron} aria-hidden />
      </Link>
    )
  }
  const Tag = as
  return (
    <Tag className={clsx(styles.row, className)}>
      {text}
      {(children != null || saved) && (
        <span className={styles.controls}>
          {saved && (
            <span className={styles.saved} role="status">
              {t('web_admin_kit_saved')}
            </span>
          )}
          {children}
        </span>
      )}
    </Tag>
  )
}
