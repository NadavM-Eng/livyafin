// The app's dialog frame (web kit; components sheet K-Dialogs), for every dialog of a web page and every chooser opened by a mouse or the keyboard: the dimmed page, an 8px-corner panel with a 1px line, the title on the start side with an optional icon and the close button at the end of its line, 480px wide (520-640 for forms with lists), the buttons on the end side; while something runs, Escape, the dim background and × do not close it. On a phone it fills the width and the buttons stack, main action on top.
import clsx from 'clsx'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '../overlays/Dialog'
import styles from './WebDialog.module.css'
import { DialogButtons } from './DialogButtons'
import { LineIcon, type LineIconName } from './LineIcon'
import { useTipProps } from './tipProps'

export type WebDialogIcon = 'danger' | 'info' | 'error' | 'attention' | 'warn'
export type WebDialogSize = 'normal' | 'form' | 'wide'

const ICON: Record<WebDialogIcon, LineIconName> = { danger: 'warn', info: 'info', error: 'error', attention: 'warn', warn: 'warn' }

export interface WebDialogProps {
  open: boolean
  onClose: () => void
  /** The title line; leave it out when the content draws its own heading (`label` then names the dialog). */
  title?: ReactNode
  label?: string
  icon?: WebDialogIcon
  /** normal 480px, form 560px (forms with lists), wide 640px. */
  size?: WebDialogSize
  /** Something is running: the dialog cannot be closed until it ends. */
  busy?: boolean
  /** The button row (quiet Cancel first, main action last). */
  buttons?: ReactNode
  children?: ReactNode
  initialFocus?: () => HTMLElement | null | undefined
  /** Focus goes back here on close (see the TV Dialog under it). */
  returnFocus?: HTMLElement | null
  className?: string
  /** A marker for tests and the code map, e.g. `data-admin-rename-device`. */
  marker?: string
}

export function WebDialog({ open, onClose, title, label, icon, size = 'normal', busy, buttons, children, initialFocus, returnFocus, className, marker }: WebDialogProps) {
  const { t } = useTranslation()
  const closeTip = useTipProps(t('web_admin_close'))
  const close = () => {
    if (!busy) onClose()
  }
  const name = label ?? (typeof title === 'string' ? title : undefined)
  return (
    <Dialog open={open} onClose={close} variant="basic" label={name} dismissOnBackdrop={!busy} initialFocus={initialFocus} returnFocus={returnFocus} className={clsx(styles.panel, className)} style={{ background: 'var(--web-dialog)' }}>
      <div className={styles.frame} data-size={size} data-web-dialog={marker ?? ''} {...(marker ? { [`data-${marker}`]: '' } : null)}>
        {title != null && (
          <h2 className={styles.title} data-icon={icon}>
            {icon && (
              <span className={styles.icon} aria-hidden="true">
                <LineIcon name={ICON[icon]} size={20} />
              </span>
            )}
            <span className={styles.titleText} dir="auto">
              {title}
            </span>
          </h2>
        )}
        {children}
        {buttons && <DialogButtons>{buttons}</DialogButtons>}
        {/* last in the tab order: focus starts on the first field or button */}
        <button type="button" className={styles.close} aria-label={t('web_admin_close')} onClick={close} disabled={busy} {...closeTip} data-web-dialog-close>
          <LineIcon name="close" size={20} />
        </button>
      </div>
    </Dialog>
  )
}
