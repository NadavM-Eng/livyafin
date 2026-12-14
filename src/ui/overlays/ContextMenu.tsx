// An item's long-press menu: after a mouse or the keyboard the web kit's Menu at the pointer or dropped from its card or button, after a finger the TV's centred list.
import type { MenuAt } from '../lib/contextMenu'
import { Menu } from '../web/Menu'
import { DialogPopup } from './DialogPopup'
import { menuRows, type DialogEntry } from './dialogItems'

export type ContextMenuProps = {
  open: boolean
  /** Item title, shown as the dialog title / menu header. */
  title: string
  items: DialogEntry[]
  /**
   * Pointer position for a mouse right-click, or the box of a "more" button or of the element the Menu key was
   * pressed on: the menu opens there as a compact popup menu. `null` (a touch long-press or a finger on "more") opens
   * the centered dialog list exactly like the TV long-press menu. Use `contextMenuPoint(event)` / `menuFrom(el)`.
   */
  point: MenuAt | null
  onClose: () => void
  /**
   * Element to give focus back to on close (usually the card). Default: the focused or just-pressed
   * element when the menu opens (src/ui/lib/inputModality.ts captureOpener).
   */
  returnFocus?: HTMLElement | null
}

/**
 * The long-press menu (upstream `ContextMenu.kt`: a `DialogPopup` at its default 1dp elevation with FA/Material
 * leading icons; only the dialogs it opens, choosers, Play with and delete, pass 3dp). Web: on a PC it is the web
 * kit's menu at the pointer or dropped from its button instead of a modal (owner, d14; CLAUDE.md "PC versus TV").
 */
export function ContextMenu({ open, title, items, point, onClose, returnFocus }: ContextMenuProps) {
  if (point == null) {
    return <DialogPopup open={open} title={title} items={items} onClose={onClose} elevation={1} returnFocus={returnFocus} />
  }
  if (!open) return null
  return <Menu at={point} items={menuRows(items)} label={title} header={title} back={returnFocus} onClose={onClose} />
}
