import { useRef, useState } from 'react'
import { bringIntoView } from '../lib/bringIntoView'
import { handleListArrowKeys } from '../lib/focus'
import { lastInputWasTouch } from '../lib/inputModality'
import { MenuList } from '../web/Menu'
import { WebDialog } from '../web/WebDialog'
import { Dialog } from './Dialog'
import styles from './DialogPopup.module.css'
import { isDivider, menuRows, type DialogEntry } from './dialogItems'
import { ListItem } from './ListItem'

export type DialogPopupProps = {
  open: boolean
  title: string
  items: DialogEntry[]
  onClose: () => void
  /** Close after any item is selected (upstream default true). */
  dismissOnClick?: boolean
  /** 1dp (default) or 3dp (context menus). */
  elevation?: 1 | 3
  /** Index into `items` of the item to focus on open (e.g. the current choice); default the first item. */
  initialFocusIndex?: number
  /** Element to give focus back to on close (see Dialog). */
  returnFocus?: HTMLElement | null
  /**
   * Web: a long list in a box as wide as its longest row (not the TV's fixed 440dp) that keeps a gap to the top
   * and the bottom of the window (the TV's dialog may run from edge to edge). Owner request, for the language list.
   * After a mouse or the keyboard the web kit's dialog shrinks the same way (wider screens).
   */
  fit?: boolean
  /** Always the TV's list (the slideshow and the Live TV guide, which stay TV), whatever opened it. */
  tv?: boolean
}

/**
 * Upstream `DialogPopup` (`ui/components/Dialogs.kt:154-271`): titleLarge title, 8dp gap, a list of
 * tv `ListItem`s with wrap-around up/down, 28dp radius, 24dp padding, 440dp wide (the platform dialog width).
 *
 * Upstream disables the items for 1s after a long-press opened the dialog (`waitToLoad`) so the held
 * OK button does not select the first item; a right-click or tap cannot leak into the dialog, so the
 * web version does not need that.
 *
 * Web (CLAUDE.md "PC versus TV"): after a mouse or the keyboard it is the web kit's dialog with the menu's rows; the
 * TV's list stays after a finger, and for `tv`. Which one is read once, when it opens.
 */
export function DialogPopup({ open, title, items, onClose, dismissOnClick = true, elevation = 1, initialFocusIndex, returnFocus, fit, tv }: DialogPopupProps) {
  const list = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState({ open: false, touch: false })
  if (frame.open !== open) setFrame({ open, touch: open && lastInputWasTouch() })
  if (!tv && !frame.touch) {
    const start = initialFocusIndex != null && initialFocusIndex >= 0 ? items[initialFocusIndex] : undefined
    const startId = start && !isDivider(start) ? (start.key ?? String(initialFocusIndex)) : undefined
    // the TV list's closing rule: after any row, unless it keeps the list open or the list does not close on a click
    const rows = menuRows(items.map((e) => (isDivider(e) ? e : { ...e, keepOpen: !((dismissOnClick && !e.keepOpen) || e.dismissOnClick) }))).map((r) =>
      r.id === startId ? { ...r, initial: true } : r,
    )
    return (
      <WebDialog
        open={open}
        onClose={onClose}
        title={title}
        className={fit ? styles.webFit : undefined}
        returnFocus={returnFocus}
        initialFocus={() => list.current?.querySelector<HTMLElement>('[data-initial-focus]')}
      >
        <MenuList ref={list} items={rows} label={title} close={onClose} />
      </WebDialog>
    )
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="popup"
      className={fit ? `${styles.panel} ${styles.fit}` : styles.panel}
      elevation={elevation}
      label={title}
      returnFocus={returnFocus}
      initialFocus={
        initialFocusIndex != null && initialFocusIndex >= 0
          ? () => {
              const el = (list.current?.children[initialFocusIndex] as HTMLElement | undefined) ?? null
              if (el) bringIntoView(el)
              return el
            }
          : undefined
      }
    >
      <div className={styles.column}>
        <h2 className={styles.title}>{title}</h2>
        <div
          ref={list}
          role="menu"
          aria-label={title}
          className={styles.list}
          onKeyDown={(e) => list.current && handleListArrowKeys(e, list.current)}
        >
          {items.map((entry, i) =>
            isDivider(entry) ? (
              <hr key={entry.key ?? i} className={styles.divider} />
            ) : (
              <ListItem
                key={entry.key ?? i}
                role="menuitem"
                headline={entry.headline}
                overline={entry.overline}
                supporting={entry.supporting}
                leading={
                  entry.leading != null ? (
                    <span style={entry.leadingColor ? { color: entry.leadingColor } : undefined}>{entry.leading}</span>
                  ) : undefined
                }
                trailing={entry.trailing}
                selected={entry.selected}
                disabled={entry.disabled}
                href={entry.href}
                onClick={() => {
                  if ((dismissOnClick && !entry.keepOpen) || entry.dismissOnClick) onClose()
                  entry.onSelect()
                }}
              />
            ),
          )}
        </div>
      </div>
    </Dialog>
  )
}
