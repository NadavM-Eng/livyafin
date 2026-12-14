// A row's actions as a menu (components sheet K-Popups): the ⋮ "more" button at the end of a row (always shown on touch) and the same items on a right-click, with their shortcuts; danger items are red and last, after a line.
import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { isTextEntry } from '../lib/focus'
import { LineIcon, type LineIconName } from './LineIcon'
import { Menu, type MenuItem } from './Menu'
import styles from './RowMenu.module.css'
import { useTipProps } from './tipProps'

export interface RowMenuItem {
  id: string
  label: string
  icon?: LineIconName
  /** Shown in the right-click menu (the row takes the key too, see `rowMenuKeys`). */
  shortcut?: string
  danger?: boolean
  /** Shown greyed with its reason at the end ("built in") and cannot be chosen. */
  disabled?: boolean
  reason?: string
  run: () => void
}

/** Danger items go last, after the others and a line; the ⋮ menu shows icons, the right-click one shortcuts. */
function orderItems(items: readonly RowMenuItem[], shortcuts: boolean): MenuItem[] {
  const list = [...items.filter((i) => !i.danger), ...items.filter((i) => i.danger)]
  return list.map(({ reason, icon, shortcut, ...i }, at) => ({
    ...i,
    icon: shortcuts ? undefined : icon,
    shortcut: shortcuts ? shortcut : undefined,
    end: i.disabled ? reason : undefined,
    lineBefore: i.danger && at > 0 && !list[at - 1].danger,
  }))
}

/** The ⋮ button that opens the row's menu. */
/** `card`: the phone card's copy of a row's ⋮ (DataTable), marked apart so the table's own stays the one tests find. */
export function RowMenu({ items, label, card }: { items: readonly RowMenuItem[]; label: string; card?: boolean }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const tip = useTipProps(label)
  if (items.length === 0) return null
  return (
    <>
      <button
        type="button"
        className={styles.more}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={anchor != null}
        {...tip}
        data-open={anchor != null || undefined}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        data-focusable
        data-admin-row-more={card ? undefined : true}
        data-admin-card-more={card || undefined}
      >
        <LineIcon name="more" size={20} />
      </button>
      {anchor && (
        <Menu at={anchor} align="end" items={orderItems(items, false)} label={label} itemMarker="admin-row-menu-item" data-admin-row-menu="more" onClose={() => setAnchor(null)} />
      )}
    </>
  )
}

/** The same items on a right-click (or the Menu key) anywhere on the row, at the pointer. */
export function useRowContextMenu(label: string) {
  const [state, setState] = useState<{ items: readonly RowMenuItem[]; x: number; y: number; back: HTMLElement | null } | null>(null)
  const open = (e: MouseEvent<HTMLElement>, items: readonly RowMenuItem[]) => {
    // a right-click in a text field keeps the browser's own menu (copy, paste)
    if (items.length === 0 || isTextEntry(e.target)) return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    // the Menu key reports no pointer position: open at the row's start
    const keyboard = e.clientX === 0 && e.clientY === 0
    const start = getComputedStyle(e.currentTarget).direction === 'rtl' ? r.right - 16 : r.left + 16
    setState({ items, x: keyboard ? start : e.clientX, y: keyboard ? r.bottom : e.clientY, back: document.activeElement as HTMLElement | null })
  }
  const menu = state && (
    <Menu
      at={{ x: state.x, y: state.y }}
      items={orderItems(state.items, true)}
      label={label}
      back={state.back}
      itemMarker="admin-row-menu-item"
      data-admin-row-menu="context"
      onClose={() => setState(null)}
    />
  )
  return { open, menu }
}

/** The row's own keys for its menu items (F2, Delete, Enter…), when focus is in the row but not in a field. */
export function rowMenuKeys(e: KeyboardEvent<HTMLElement>, items: readonly RowMenuItem[]) {
  if (isTextEntry(e.target) || (e.target as Element).closest('[role="menu"]') || e.altKey || e.ctrlKey || e.metaKey) return
  const keyName = e.key === 'Delete' ? 'Del' : e.key
  const item = items.find((i) => i.shortcut === keyName && (keyName !== 'Enter' || e.target === e.currentTarget))
  if (!item) return
  e.preventDefault()
  item.run()
}
