// A grid scroller's content width in pixels, kept current as the scroller resizes.
import { useLayoutEffect, useRef, useState } from 'react'
import { gridContentWidthPx } from '../../../lib/library/gridColumns'
import { observeResize } from '../../../ui'

/** `loaded` is when the scroller element exists. */
export function useGridWidth(loaded: boolean) {
  const scroller = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    setWidth(gridContentWidthPx(el))
    return observeResize(el, () => setWidth(gridContentWidthPx(el)))
  }, [loaded])
  return { scroller, width }
}
