import { isValidElement, type ReactNode } from 'react'
import { Switch } from '../inputs/Switch'
import type { MenuItem } from '../web/Menu'
import { SelectedDot } from './SelectedDot'

/** One row of a `DialogPopup` / `ContextMenu` (upstream `DialogItem`). */
export type DialogItem = {
  kind?: 'item'
  /** Stable key; defaults to the index. */
  key?: string
  headline: ReactNode
  overline?: ReactNode
  supporting?: ReactNode
  /** Usually a `FaIcon` or `MaterialIcon`. */
  leading?: ReactNode
  trailing?: ReactNode
  /** Color of the leading icon (red for destructive / favorite, as upstream `iconColor`). */
  leadingColor?: string
  selected?: boolean
  disabled?: boolean
  onSelect: () => void
  /** Close after selecting even when the dialog's `dismissOnClick` is false. */
  dismissOnClick?: boolean
  /**
   * Stay open after selecting even when the dialog closes on click (upstream `DialogItem(dismissOnClick = false)`
   * in a menu: the dialog it opens shows on top of the menu, and Back / Escape returns to the menu).
   */
  keepOpen?: boolean
  href?: string
}

/** `DialogItemDivider`: a HorizontalDivider in a 16dp slot. */
export type DialogDivider = { kind: 'divider'; key?: string }

export type DialogEntry = DialogItem | DialogDivider

export function isDivider(e: DialogEntry): e is DialogDivider {
  return e.kind === 'divider'
}

/**
 * What a TV row says about being chosen, as the web kit's rows say it: a selected dot is one choice of a set (a radio,
 * with the ✓ in its place), a trailing switch one that can be on with others (a checkbox), `selected` a choice too;
 * anything else is an action. Every option of a chooser thus reads as a choice, chosen or not.
 */
function choice(e: DialogItem): Pick<MenuItem, 'checked' | 'toggle' | 'icon' | 'end'> {
  if (isValidElement<{ selected?: boolean }>(e.leading) && e.leading.type === SelectedDot) return { checked: !!e.leading.props.selected, icon: undefined, end: e.trailing }
  const icon = isValidElement(e.leading) ? e.leading : undefined
  if (isValidElement<{ checked?: boolean }>(e.trailing) && e.trailing.type === Switch) return { checked: !!e.trailing.props.checked, toggle: true, icon, end: undefined }
  return { checked: e.selected, icon, end: e.trailing }
}

/** The TV list's entries as the web kit's menu rows (Menu, DialogPopup after a mouse): a divider becomes a line above the next row. */
export function menuRows(entries: readonly DialogEntry[]): MenuItem[] {
  const rows: MenuItem[] = []
  let line = false
  entries.forEach((e, i) => {
    if (isDivider(e)) {
      line = rows.length > 0
      return
    }
    rows.push({
      id: e.key ?? String(i),
      label: e.headline,
      detail: e.supporting ?? e.overline,
      iconColor: e.leadingColor,
      disabled: e.disabled,
      ...choice(e),
      href: e.href,
      keepOpen: e.keepOpen,
      lineBefore: line,
      run: e.onSelect,
    })
    line = false
  })
  return rows
}
