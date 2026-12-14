// An open web kit pop-up (Select, Menu, the admin pickers) follows its anchor while the page scrolls (useAnchoredOverlay places it again when told to).
import { useLayoutEffect, useRef } from 'react'

/** While `open`, runs `place` at once and again whenever the window resizes or anything scrolls. */
export function useFollowAnchor(open: boolean, place: () => void): void {
  const latest = useRef(place)
  useLayoutEffect(() => {
    latest.current = place
  })
  useLayoutEffect(() => {
    if (!open) return
    const run = () => latest.current()
    run()
    window.addEventListener('resize', run)
    window.addEventListener('scroll', run, true)
    return () => {
      window.removeEventListener('resize', run)
      window.removeEventListener('scroll', run, true)
    }
  }, [open])
}
