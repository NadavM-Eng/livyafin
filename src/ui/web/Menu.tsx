// The app's one menu (web kit, the admin sheet K-Popups), and its rows on their own for a chooser dialog (MenuList): dropped from its button (start or end edge; it follows the button as the page scrolls), at the pointer after a right-click, or from the focused item after the Menu key; arrows, Home/End and typing move, Enter chooses, Escape and Tab close and give focus back.
import { isValidElement, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { focusFromScript } from '../lib/inputModality'
import { MENU_EDGE_MARGIN, menuPositionBelow, type MenuBox } from '../lib/menuPosition'
import { useAnchoredOverlay, type OverlayAnchor } from '../lib/useAnchoredOverlay'
import { LineIcon, type LineIconName } from './LineIcon'
import styles from './Menu.module.css'
import { useFollowAnchor } from './usePopupEvents'

export interface MenuItem {
  id: string
  label: ReactNode
  /** A line icon, or a drawn one (a TV page's own); the slot stays empty when another row has one, so labels line up. */
  icon?: LineIconName | ReactElement
  iconColor?: string
  /** A key shown at the end ("F2", "D"). */
  shortcut?: string
  danger?: boolean
  /** Greyed; it cannot be chosen. */
  disabled?: boolean
  /** At the row's end: why it is greyed, a switch, a length. */
  end?: ReactNode
  /** A second line under the label (a chooser's "local trailer", a server's name). */
  detail?: ReactNode
  /** Opens a second menu: a chevron at the end. */
  submenu?: boolean
  /** A choice (a sort, a view, a filter's value): read out as chosen or not, ✓ when chosen; one of a set unless `toggle`. */
  checked?: boolean
  /** One of several that can be on at once (a filter's values): read out as a checkbox, not as one of a set. */
  toggle?: boolean
  /** Focus starts here (the current choice), else on the first row. */
  initial?: boolean
  /** A line above it. */
  lineBefore?: boolean
  href?: string
  /** Stays open after it runs: a dialog opens on top of the menu, or more values can be picked. */
  keepOpen?: boolean
  /** Gets the row (a second menu opens beside it). */
  run: (row: HTMLElement) => void
}

export type MenuProps = {
  /** The button or box it drops from, or the pointer. */
  at: OverlayAnchor
  items: readonly MenuItem[]
  label: string
  onClose: () => void
  /** A caption above the rows (the title a right-click menu is for). */
  header?: ReactNode
  /** Which edge of the button it lines up with (logical: `end` is the left in Hebrew). */
  align?: 'start' | 'end'
  /** Its own place for a second menu beside the first. */
  place?: (at: OverlayAnchor, size: { width: number; height: number }) => { left: number; top: number }
  /** Focus goes back here on close (default: the button, or what had focus). */
  back?: HTMLElement | null
  /** Each row gets `data-<itemMarker>="<id>"` (tests, the code map). */
  itemMarker?: string
  /** Runs before the menu's own keys; a key it handles (preventDefault) goes no further. */
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void
  /** Under the rows: a spinner, "no results". */
  children?: ReactNode
  className?: string
  [marker: `data-${string}`]: string | boolean | undefined
}

/** Below or above its button, start or end edges lined up (M3's rule); at a pointer, opening away from the window's edge. */
function placeMenu(at: OverlayAnchor, size: { width: number; height: number }, align: 'start' | 'end' = 'start') {
  if (at instanceof HTMLElement || !('x' in at)) return menuPositionBelow(at, size, align)
  const vw = window.innerWidth
  const vh = window.innerHeight
  const rtl = getComputedStyle(document.documentElement).direction === 'rtl'
  const m = MENU_EDGE_MARGIN
  let left = rtl ? at.x - size.width : at.x
  let top = at.y
  if (left + size.width > vw - m) left = at.x - size.width
  if (top + size.height > vh - m) top = at.y - size.height
  return {
    left: Math.min(Math.max(m, left), Math.max(m, vw - size.width - m)),
    top: Math.min(Math.max(m, top), Math.max(m, vh - size.height - m)),
  }
}

const inBox = (b: MenuBox, x: number, y: number) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom
/** Whether `t` is in a menu or dialog opened after `menu` (pop-ups are portals on <body>, stacked in document order). */
function inLayerAbove(menu: HTMLElement, t: Element): boolean {
  const layer = t.closest('body > *')
  if (!layer || layer === menu || !(menu.compareDocumentPosition(layer) & Node.DOCUMENT_POSITION_FOLLOWING)) return false
  const pop = '[role="dialog"], [role="menu"]'
  return layer.matches(pop) || !!layer.querySelector(pop)
}
/**
 * Presses outside that leave it open: one on the box it dropped from (the card that opened it), and one in a menu or
 * dialog opened above it (a second menu, a chooser from one of its rows): it stays under them, as the TV's long-press
 * list does under its choosers (upstream dismissOnClick = false).
 */
const keepOpenOn = (at: OverlayAnchor, t: Node, e: PointerEvent, menu: HTMLElement) =>
  (!(at instanceof HTMLElement) && 'left' in at && inBox(at, e.clientX, e.clientY)) || (t instanceof Element && inLayerAbove(menu, t))

/** Type-ahead: the next row whose text starts with what was typed in the last half second. */
function useTypeAhead() {
  const typed = useRef({ text: '', at: 0 })
  return (key: string, rows: HTMLElement[], from: number): HTMLElement | undefined => {
    const now = Date.now()
    const t = typed.current
    t.text = now - t.at > 500 ? key : t.text + key
    t.at = now
    // one letter again and again steps through the rows that start with it
    const one = [...t.text].every((c) => c === t.text[0])
    const want = (one ? t.text[0] : t.text).toLocaleLowerCase()
    const start = one ? from + 1 : from
    for (let i = 0; i < rows.length; i++) {
      const row = rows[(start + i + rows.length) % rows.length]
      if ((row.textContent ?? '').trim().toLocaleLowerCase().startsWith(want)) return row
    }
    return undefined
  }
}

export function Menu({ at, items, label, onClose, header, align = 'start', place, back, itemMarker, onKeyDown, children, className, ...markers }: MenuProps) {
  // under a button it follows the button while the page scrolls, as the kit's other pop-ups do (Select)
  const [moves, setMoves] = useState(0)
  useFollowAnchor(at instanceof HTMLElement, () => setMoves((n) => n + 1))
  const { ref: menu, style, close } = useAnchoredOverlay({
    open: true,
    anchor: at,
    onClose,
    place: place ?? ((a, size) => placeMenu(a, size, align)),
    placeKey: `${align},${moves}`,
    returnFocus: back,
    keepOpenOn,
  })
  return createPortal(
    <div
      {...markers}
      ref={menu}
      // the visible pop-up is the menu (its caption and rows inside it); the rows' own box is only their layout
      role="menu"
      aria-label={label}
      data-focus-trap
      className={className ? `${styles.menu} ${className}` : styles.menu}
      style={style}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' && e.key !== 'Tab') return
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* the caption repeats the menu's name for the eye */}
      {header != null && (
        <div className={styles.header} aria-hidden="true">
          {header}
        </div>
      )}
      <MenuList items={items} itemMarker={itemMarker} onKeyDown={onKeyDown} close={close}>
        {children}
      </MenuList>
    </div>,
    document.body,
  )
}

export type MenuListProps = {
  items: readonly MenuItem[]
  /** Its name as a menu on its own (in a dialog); left out inside a Menu, which is the menu itself. */
  label?: string
  /** Runs after a row that does not keep it open. */
  close: () => void
  itemMarker?: string
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void
  children?: ReactNode
  ref?: Ref<HTMLDivElement>
}

/**
 * The menu's rows with their keys (arrows wrap, Home/End, typing finds a row), on their own: the Menu draws them in
 * its pop-up, and a chooser dialog in its frame (DialogPopup after a mouse or the keyboard).
 */
export function MenuList({ items, label, close, itemMarker, onKeyDown, children, ref }: MenuListProps) {
  const list = useRef<HTMLDivElement | null>(null)
  const find = useTypeAhead()
  // rows that arrive later (a filter's values): focus moves to the starting one when it appears
  const initial = items.some((i) => i.initial)
  const hadInitial = useRef(initial)
  useEffect(() => {
    if (initial && !hadInitial.current) {
      const row = list.current?.querySelector<HTMLElement>('[data-initial-focus]')
      if (row) focusFromScript(row)
    }
    hadInitial.current = initial
  }, [initial])

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented) return
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    const now = rows.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => rows[(i + rows.length) % rows.length]?.focus()
    if (e.key === 'ArrowDown') go(now + 1)
    else if (e.key === 'ArrowUp') go(now - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(rows.length - 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      /* stay in the list */
    } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) find(e.key, rows, now)?.focus()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const icons = items.some((i) => i.icon != null || i.checked != null)
  return (
    <div
      ref={(el) => {
        list.current = el
        if (typeof ref === 'function') ref(el)
        else if (ref) ref.current = el
      }}
      role={label != null ? 'menu' : 'none'}
      aria-label={label}
      className={styles.list}
      onKeyDown={onKey}
    >
      {items.map((item) => (
        <Row key={item.id} item={item} icons={icons} marker={itemMarker} close={close} />
      ))}
      {children}
    </div>
  )
}

function Row({ item, icons, marker, close }: { item: MenuItem; icons: boolean; marker?: string; close: () => void }) {
  const icon = typeof item.icon === 'string' ? <LineIcon name={item.icon} size={18} /> : isValidElement(item.icon) ? item.icon : item.checked ? <LineIcon name="check" size={18} /> : null
  const props = {
    role: item.checked == null ? 'menuitem' : item.toggle ? 'menuitemcheckbox' : 'menuitemradio',
    'aria-checked': item.checked,
    'aria-disabled': item.disabled || undefined,
    'aria-haspopup': item.submenu ? ('menu' as const) : undefined,
    className: styles.item,
    'data-danger': item.danger || undefined,
    'data-initial-focus': item.initial || undefined,
    'data-focusable': true,
    ...(marker ? { [`data-${marker}`]: item.id } : null),
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (item.disabled) {
        e.preventDefault()
        return
      }
      if (!item.keepOpen) close()
      item.run(e.currentTarget)
    },
  }
  const body = (
    <>
      {icons && (
        <span className={styles.icon} style={item.iconColor ? { color: item.iconColor } : undefined}>
          {icon}
        </span>
      )}
      {/* each line takes its own direction (a Hebrew name in an English list) but lines up with the page */}
      <span className={styles.label}>
        <bdi>{item.label}</bdi>
        {item.detail != null && (
          <bdi className={styles.detail}>{item.detail}</bdi>
        )}
      </span>
      {item.end != null && <span className={styles.key}>{item.end}</span>}
      {item.submenu && <LineIcon name="chevronEnd" size={18} className={styles.chevron} />}
      {item.shortcut && !item.disabled && (
        <kbd className={styles.key} aria-hidden="true">
          {item.shortcut}
        </kbd>
      )}
    </>
  )
  return (
    <>
      {item.lineBefore && <div className={styles.line} role="separator" />}
      {item.href != null && !item.disabled ? (
        <a {...props} href={item.href}>
          {body}
        </a>
      ) : (
        <button {...props} type="button">
          {body}
        </button>
      )}
    </>
  )
}
