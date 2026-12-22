// The props every calendar entry element gets: click or Enter opens the details, right-click / Shift+F10 / the Menu key / a touch long-press opens the menu, and the hover / keyboard-focus tip (the app's TipLayer).
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLongPress } from '../../ui'
import { contextMenuPoint } from '../../ui/lib/contextMenu'
import { useCalendarUi } from './calendarUiContext'
import { entryTipText } from './entryText'
import type { CalendarEntry } from './types'

export interface EntryProps {
  role: 'button'
  tabIndex: 0
  'data-focusable': true
  'data-calendar-entry': string
  'data-tip-title': string
  'data-tip': string
  onClick: (e: MouseEvent<HTMLElement>) => void
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
  onContextMenu: ((e: MouseEvent<HTMLElement>) => void) | undefined
  onPointerDown: (e: PointerEvent<HTMLElement>) => void
  onPointerMove: (e: PointerEvent<HTMLElement>) => void
  onPointerUp: () => void
  onPointerCancel: () => void
}

/** `onActivate` replaces "open the details" (a collapsed group opens or closes instead). */
export function useEntryProps(entry: CalendarEntry, onActivate?: () => void): EntryProps {
  const ui = useCalendarUi()
  const { t } = useTranslation()
  const long = useLongPress((el) => ui.openMenu(entry, el))
  const activate = onActivate ?? (() => ui.openDetails(entry))
  return {
    role: 'button',
    tabIndex: 0,
    'data-focusable': true,
    'data-calendar-entry': entry.key,
    'data-tip-title': entry.event.title,
    'data-tip': entryTipText(t, entry, ui.locale),
    onClick: (e) => {
      e.stopPropagation()
      activate()
    },
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        activate()
      } else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        e.preventDefault()
        ui.openMenu(entry, e.currentTarget)
      }
    },
    onContextMenu: long.wrapContextMenu((e: MouseEvent<HTMLElement>) => {
      e.preventDefault()
      ui.openMenu(entry, contextMenuPoint(e) ?? e.currentTarget)
    }),
    onPointerDown: long.onPointerDown,
    onPointerMove: long.onPointerMove,
    onPointerUp: long.onPointerUp,
    onPointerCancel: long.onPointerCancel,
  }
}
