// The shared core of an anchored pop-up (the web kit's Menu and Popover): placed by its own rule and kept there as it resizes, closed by Back, a press outside or a window resize, focus moved in once placed and given back on close.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { focusableIn } from './focus'
import { captureOpeners, focusFromScript, holdFocusLook, keepFocusThroughPress, liveOpener, registerOverlay, restoreFocusToOpeners } from './inputModality'
import type { MenuBox } from './menuPosition'
import { observeResize } from './observeResize'
import { useCloseOnBack } from './useCloseOnBack'

/** An element (a button), a box (a title card's area) or a pointer position (a right-click). */
export type OverlayAnchor = HTMLElement | MenuBox | { x: number; y: number }

/** What a press gives focus to by itself. */
const FOCUS_TAKING = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable="true"], [data-focusable]'

export type AnchoredOverlayOptions<A extends OverlayAnchor> = {
  open: boolean
  anchor: A | null
  onClose: () => void
  /** Where the box goes for this anchor and its layout size (kept on screen). */
  place: (anchor: A, size: { width: number; height: number }) => { left: number; top: number }
  /** Anything else that moves it (alignment, gap): it is placed again when this changes. */
  placeKey?: string
  /** Element to give focus back to on close. Default: an element anchor, else what had focus, else what was just pressed. */
  returnFocus?: HTMLElement | null
  /** A press outside the box that still leaves it open (besides one on an element anchor, which toggles it itself). */
  keepOpenOn?: (anchor: A, target: Node, e: PointerEvent, box: HTMLElement) => boolean
}

/** `ref` and `style` go on the pop-up's own element; `close` closes it as an outside press does. */
/** `E` is the pop-up's own element (a list may be a `ul`). */
export function useAnchoredOverlay<A extends OverlayAnchor, E extends HTMLElement = HTMLDivElement>({
  open,
  anchor,
  onClose,
  place,
  placeKey,
  returnFocus,
  keepOpenOn,
}: AnchoredOverlayOptions<A>) {
  const box = useRef<E>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  // Declared before the effects below, so they read this render's values.
  const latest = useRef({ onClose, anchor, place, returnFocus, keepOpenOn })
  useLayoutEffect(() => {
    latest.current = { onClose, anchor, place, returnFocus, keepOpenOn }
  })
  // the phone's Back closes it instead of leaving the page under it
  useCloseOnBack(open, () => latest.current.onClose())
  // Point anchors are often fresh objects; key the effects on their value, not identity.
  const anchorKey =
    anchor == null ? null : anchor instanceof HTMLElement ? anchor : 'x' in anchor ? `${anchor.x},${anchor.y}` : `${anchor.left},${anchor.top},${anchor.right},${anchor.bottom}`

  useLayoutEffect(() => {
    const a = latest.current.anchor
    const el = box.current
    if (!open || !a || !el) {
      setPos(null)
      return
    }
    const update = () => {
      // layout size: an opening animation scales the box, which must not move it
      const next = latest.current.place(a, { width: el.offsetWidth, height: el.offsetHeight })
      setPos((prev) => (prev && prev.left === next.left && prev.top === next.top ? prev : next))
    }
    update()
    // content that arrives later (filter values) changes the size: place it again
    return observeResize(el, update)
  }, [open, anchorKey, placeKey])

  useLayoutEffect(() => {
    if (!open) return
    const a = latest.current.anchor
    const openers = captureOpeners(latest.current.returnFocus ?? (a instanceof HTMLElement ? a : null))
    // for a dialog opened from one of the entries: the entry is gone with the pop-up
    if (box.current) registerOverlay(box.current, openers)
    // the opener keeps its focused look under the open pop-up, as behind a dialog
    const release = holdFocusLook(liveOpener(openers))
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      // a press on the anchor button is left to its own click handler (which toggles the pop-up)
      if (a instanceof HTMLElement && a.contains(t)) return
      const el = box.current
      if (!el || el.contains(t)) return
      if (a && latest.current.keepOpenOn?.(a, t, e, el)) return
      // A press on a control takes focus there as usual. One on empty space would only take it off the opener
      // that gets it back now (to the page area or to nothing).
      if (!(t instanceof Element && t.closest(FOCUS_TAKING))) keepFocusThroughPress(e)
      latest.current.onClose()
    }
    const onResize = () => latest.current.onClose()
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('resize', onResize)
      release()
      restoreFocusToOpeners(openers)
    }
  }, [open, anchorKey])

  // Focus moves in once the box is placed: it is visibility:hidden until then and cannot take focus (without this,
  // Esc and the arrow keys did not reach a pop-up opened by a click or a key). `data-initial-focus` marks the entry
  // to start on (the current choice), else the first.
  const placed = open && pos != null
  useEffect(() => {
    if (!placed || !box.current) return
    const first = box.current.querySelector<HTMLElement>('[data-initial-focus]') ?? focusableIn(box.current)[0]
    if (first) focusFromScript(first)
  }, [placed])

  const style: CSSProperties = pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: 'hidden' }
  return { ref: box, style, close: () => latest.current.onClose() }
}
