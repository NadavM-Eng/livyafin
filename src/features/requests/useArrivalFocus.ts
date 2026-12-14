// Request content's search takes focus when the page opens with a mouse or keyboard (not on touch screens: no surprise keyboard), unless something on the page already has it.
import { useLayoutEffect, type RefObject } from 'react'
import { mediaMatches } from '../../lib/media'

export function useArrivalFocus(inputRef: RefObject<HTMLInputElement | null>): void {
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.setAttribute('data-focus-default', '')
    if (!mediaMatches('(hover: hover) and (pointer: fine)')) return
    const a = document.activeElement
    if (!a || a === document.body || !a.closest('[data-page-root]')) input.focus({ preventScroll: true })
    // on mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
