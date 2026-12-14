// The small "Display" menu at the end of every admin top bar: display choices saved per user (now one, lines between rows for more contrast), as a checkable item in the app's menu look.
import { useId, useState, type KeyboardEvent } from 'react'
import { useFollowAnchor } from '../../../ui/web/usePopupEvents'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { menuPositionBelow } from '../../../ui/lib/menuPosition'
import { useAnchoredOverlay } from '../../../ui/lib/useAnchoredOverlay'
import { WebButton } from '../../../ui/web/WebButton'
import { LineIcon } from '../../../ui/web/LineIcon'
import styles from './DisplayMenu.module.css'
import { useAdminDisplay } from './displayStore'

export function DisplayMenu() {
  const { t } = useTranslation()
  const id = useId()
  const [display, change] = useAdminDisplay()
  // the button that opened it; null while closed
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const open = anchor != null
  // the top bar scrolls with the page: the menu is placed again on every scroll, so it stays under its button
  const [scrolls, setScrolls] = useState(0)
  useFollowAnchor(open, () => setScrolls((n) => n + 1))
  const { ref: menu, style, close } = useAnchoredOverlay({ open, anchor, onClose: () => setAnchor(null), place: menuPositionBelow, placeKey: String(scrolls) })

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      // one item: the keys stay in the menu instead of moving the page's focus
      e.preventDefault()
      e.stopPropagation()
    }
  }

  return (
    <>
      <WebButton
        kind="textMuted"
        icon
        label={t('web_admin_shell_display')}
        title={t('web_admin_shell_display')}
        onClick={(e) => (open ? close() : setAnchor(e.currentTarget))}
        data-admin-action="display"
        data-open={open || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
      >
        <LineIcon name="display" size={20} />
      </WebButton>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={`${id}-menu`}
            role="menu"
            aria-label={t('web_admin_shell_display')}
            className={styles.menu}
            style={style}
            onKeyDown={onMenuKey}
            data-admin-display-menu
          >
            <div className={styles.heading} aria-hidden="true">
              {t('web_admin_shell_display')}
            </div>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={display.rowLines}
              className={styles.item}
              onClick={() => change({ rowLines: !display.rowLines })}
              data-admin-display="row-lines"
            >
              <span className={styles.check} aria-hidden="true">
                {display.rowLines && (
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
              <span className={styles.text}>
                <span>{t('web_admin_shell_row_lines')}</span>
                <span className={styles.help}>{t('web_admin_shell_row_lines_help')}</span>
              </span>
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
