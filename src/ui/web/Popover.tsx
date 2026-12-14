// The web kit's anchored panel (the Calendar's filters, its "N more" day list): the menus' surface under its button or at the pointer, start- or end-aligned; Tab stays inside, Escape or a press outside closes it and focus goes back.
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { focusableIn, handleListArrowKeys } from '../lib/focus'
import { useAnchoredOverlay } from '../lib/useAnchoredOverlay'
import { dp } from '../../theme/scale'
import styles from './Popover.module.css'

export type PopoverAnchor = HTMLElement | { x: number; y: number }

export type PopoverProps = {
  open: boolean
  anchor: PopoverAnchor | null
  onClose: () => void
  children: ReactNode
  /** Which edge of the anchor it lines up with (logical: `end` is the left in Hebrew). */
  align?: 'start' | 'end'
  label?: string
  className?: string
  /** Up/Down move between its entries (the day list). */
  listKeys?: boolean
  [marker: `data-${string}`]: string | undefined
}

const MARGIN = 8
/** Under its button. */
const GAP = 4

export function Popover({ open, anchor, onClose, children, align = 'start', label, className, listKeys, ...markers }: PopoverProps) {
  // under the anchor (above when there is no room), lined up with its start or end edge, kept on screen
  const place = (a: PopoverAnchor, { width: w, height: h }: { width: number; height: number }) => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const rtl = getComputedStyle(document.documentElement).direction === 'rtl'
    const r = a instanceof HTMLElement ? a.getBoundingClientRect() : { left: a.x, right: a.x, top: a.y, bottom: a.y }
    const g = a instanceof HTMLElement ? dp(GAP) : 0
    const startEdgeLeft = rtl ? r.right - w : r.left
    const endEdgeLeft = rtl ? r.left : r.right - w
    let left = align === 'start' ? startEdgeLeft : endEdgeLeft
    let top = r.bottom + g
    if (top + h > vh - MARGIN && r.top - g - h >= MARGIN) top = r.top - g - h
    left = Math.min(Math.max(MARGIN, left), Math.max(MARGIN, vw - w - MARGIN))
    top = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, vh - h - MARGIN))
    return { left, top }
  }
  // focus in, outside presses close, focus back to the opener on close
  const { ref: box, style, close } = useAnchoredOverlay({ open, anchor, onClose, place, placeKey: align })

  if (!open || typeof document === 'undefined') return null
  return createPortal(
    <div
      {...markers}
      ref={box}
      role="dialog"
      aria-label={label}
      aria-modal={false}
      data-focus-trap
      className={className ? `${styles.popover} ${className}` : styles.popover}
      style={style}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          close()
          return
        }
        if (e.key === 'Tab' && box.current) {
          const items = focusableIn(box.current)
          if (items.length === 0) return
          const first = items[0]
          const last = items[items.length - 1]
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault()
            last.focus()
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
          return
        }
        if (listKeys && box.current) handleListArrowKeys(e, box.current)
      }}
    >
      {children}
    </div>,
    document.body,
  )
}
