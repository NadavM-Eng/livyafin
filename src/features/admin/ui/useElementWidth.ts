// The width of an element in CSS pixels, kept current with a ResizeObserver, so a chart draws at its real size (text never scales with the panel).
import { observeResize } from '../../../ui/lib/observeResize'
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

export function useElementWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    return observeResize(el, () => setWidth(el.clientWidth))
  }, [])
  return [ref, width]
}
