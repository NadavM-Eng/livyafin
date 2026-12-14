import { useLayoutEffect, type RefObject } from 'react'
import { observeResize } from '../../../ui'

/**
 * CSS height that reaches from `top` (document px) to the bottom of the window, less what a fixed bar at the
 * bottom edge reserves (`--page-bottom-reserve`, set by the music mini player). The page has its own scroller
 * that does not chain to the document, so anything under the bar could never be scrolled into view.
 */
export const heightBelow = (top: number, min = 0) => `max(${min}px, calc(${Math.floor(window.innerHeight - top)}px - var(--page-bottom-reserve, 0px)))`

/**
 * Sizes `ref` to the space left below its top edge, at least `min`: again when the window or anything above it changes
 * height (the shell's top bar on phones, Discover's tab strip collapsing, SE-15). Not `active`: no height, normal page
 * flow; a page whose element appears later passes `active` so the hook looks again.
 */
export function useFitViewport(ref: RefObject<HTMLElement | null>, active = true, min = 0) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (!active) return void (el.style.height = '')
    const fit = () => {
      el.style.height = heightBelow(el.getBoundingClientRect().top + window.scrollY, min)
    }
    fit()
    window.addEventListener('resize', fit)
    const above: Element[] = el.parentElement ? [el.parentElement] : []
    for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
      for (let sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) above.push(sib)
    }
    const stopObserving = observeResize(above, fit)
    return () => {
      window.removeEventListener('resize', fit)
      stopObserving()
    }
  }, [ref, active, min])
}
