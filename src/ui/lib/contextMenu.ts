import type { MouseEvent as ReactMouseEvent } from 'react'
import { lastInput, lastInputWasTouch, lastPointerType } from './inputModality'
import { layoutBox, type MenuBox } from './menuPosition'

export type MenuPoint = { x: number; y: number }
/** Where a menu opens: at a pointer position, or dropped from a box. */
export type MenuAt = MenuPoint | MenuBox

/**
 * Where to open a context menu for a `contextmenu` event: the pointer position for a mouse/pen
 * right-click, or `null` (open as the centered TV-style dialog) for the keyboard Menu key /
 * Shift+F10 and for touch long-press.
 *
 * Decided from the input that acted last (src/ui/lib/inputModality.ts): a right-click is preceded by its
 * pointerdown, the Menu key by its keydown, a touch long-press by a touch pointerdown.
 */
export function contextMenuPoint(e: ReactMouseEvent | MouseEvent): MenuPoint | null {
  const native = ('nativeEvent' in e ? e.nativeEvent : e) as MouseEvent & { pointerType?: string }
  if (native.pointerType === 'touch') return null
  if (lastInput() === 'keyboard' || lastPointerType() === 'touch') return null
  return { x: native.clientX, y: native.clientY }
}

/**
 * Web: where a menu opened from `el` goes (a "more" button, or the element the keyboard Menu key was pressed on): on
 * a PC dropped from it, as the sort and filter menus are; after a finger, null (the centered TV-style list). The box
 * is taken now: a card's "more" button hides once the pointer leaves the card (owner, d14).
 */
export function menuFrom(el: HTMLElement): MenuBox | null {
  return lastInputWasTouch() ? null : layoutBox(el)
}
