// The app's one setting row (design D, every admin and Settings page): the label (a gold dot when it has an unsaved change, ↻ when it needs a restart) and its help on the start side, the control (and "Saved") on the end side; a whole row may be a link (with a chevron) or a button; `indent` for a setting under another.
import clsx from 'clsx'
import type { MouseEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { LineIcon } from './LineIcon'
import styles from './FormRow.module.css'
import { Switch } from '../inputs/Switch'

export type FormRowProps = {
  label: ReactNode
  /** A quiet line under the label. */
  help?: ReactNode
  children?: ReactNode
  changed?: boolean
  indent?: boolean
  /** `label` makes a click on the text reach the single control; `div` for rows with several controls. */
  as?: 'label' | 'div'
  /** Marker for tests (`data-admin-field`). */
  field?: string
  className?: string
  /** What is wrong with the value (K-Controls): a red line under the control; Save waits until it is fixed. */
  error?: string | null
  /** The whole row opens a page: a link with a chevron at its end. */
  to?: string
  /** The whole row is a button (a Settings row that opens a dialog or a list): a quiet fill on hover, the ring on focus. */
  onClick?: () => void
  onContextMenu?: (e: MouseEvent<HTMLElement>) => void
  /** A button row that cannot be used now: greyed, and still focusable. */
  disabled?: boolean
  /** "Saved", after a short page saved this row. */
  saved?: boolean
  /** ↻ after the label: the setting takes effect after a restart. */
  restart?: boolean
}

export function FormRow({ label, help, children, changed, indent, as = 'div', field, className, error, to, onClick, onContextMenu, disabled, saved, restart }: FormRowProps) {
  const { t } = useTranslation()
  const action = to != null || onClick != null
  const cls = clsx(styles.row, indent && styles.indent, action && styles.actionRow, className)
  const body = (
    <>
      <span className={styles.text}>
        <span className={styles.label}>
          {label}
          {restart && (
            <span className={styles.restart} role="img" aria-label={t('web_admin_net_needs_restart')} data-tip={t('web_admin_net_needs_restart')}>
              <LineIcon name="refresh" size={14} />
            </span>
          )}
          {changed && <span className={styles.dot} role="img" aria-label={t('web_admin_kit_unsaved_label')} />}
        </span>
        {help && <span className={styles.help}>{help}</span>}
      </span>
      {(children != null || saved) && (
        <span className={styles.control}>
          {saved && (
            <span className={styles.saved} role="status">
              {t('web_admin_kit_saved')}
            </span>
          )}
          {children}
        </span>
      )}
      {to != null && <LineIcon name="chevronEnd" size={18} className={styles.chevron} />}
      {error && (
        <span className={styles.error} role="alert" data-admin-field-error>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M9 9l6 6M15 9l-6 6" />
          </svg>
          {error}
        </span>
      )}
    </>
  )
  const marks = { 'data-admin-field': field, 'data-admin-row': true }
  if (to != null) {
    return (
      <Link to={to} className={cls} onContextMenu={onContextMenu} data-focusable {...marks}>
        {body}
      </Link>
    )
  }
  if (onClick != null) {
    return (
      <button
        type="button"
        className={cls}
        onClick={() => !disabled && onClick()}
        onContextMenu={onContextMenu}
        aria-disabled={disabled || undefined}
        data-focusable
        {...marks}
      >
        {body}
      </button>
    )
  }
  const Tag = as
  return (
    <Tag className={cls} onContextMenu={onContextMenu} {...marks}>
      {body}
    </Tag>
  )
}

/** A row whose control is a switch; the whole line toggles it. */
export function SwitchRow({
  label,
  checked,
  onChange,
  changed,
  indent,
  disabled,
  help,
  field,
  className,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  changed?: boolean
  indent?: boolean
  disabled?: boolean
  help?: ReactNode
  field?: string
  className?: string
}) {
  return (
    // a label: a click anywhere on the row toggles the switch, which it names
    <FormRow as="label" label={label} help={help} changed={changed} indent={indent} field={field} className={className}>
      <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </FormRow>
  )
}

/** Quiet text actions at a row's end ("Set new", "Remove", "Choose"): primary colour, error colour for `danger`. */
export function RowAction({ children, onClick, danger, disabled, name }: { children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean; name?: string }) {
  return (
    <button type="button" className={clsx(styles.action, danger && styles.danger)} onClick={onClick} disabled={disabled} data-focusable data-admin-row-action={name}>
      {children}
    </button>
  )
}

/** The quiet value text before row actions ("Set", "All channels"). */
export function RowValue({ children }: { children: ReactNode }) {
  return (
    <span className={styles.value} dir="auto">
      {children}
    </span>
  )
}
