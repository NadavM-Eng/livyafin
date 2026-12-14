import { useCallback, useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { sessionTable } from '../lib/sessionTable'

// Scroll positions per history entry (location.key) and container key. Kept in sessionStorage so a
// reload of the tab keeps them, like the browser does for the window.
const positions = sessionTable<{ x: number; y: number }>('wholphin.scroll.v1', 200)

/**
 * Remembers and restores the scroll position of a nested scroll container for the current history entry,
 * so Back returns to where the user was (window scrolling is handled by <ScrollRestoration/>).
 *
 *   const ref = useScrollRestore('grid')
 *   <div ref={ref} style={{ overflow: 'auto' }}>…</div>
 *
 * Content that loads asynchronously: the position is re-applied until the container is tall enough
 * (up to ~2 s), so virtualized lists can restore once their data arrives.
 */
export function useScrollRestore<T extends HTMLElement = HTMLElement>(key: string) {
  const location = useLocation()
  const storeKey = `${location.key}:${key}`
  const elRef = useRef<T | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  const ref = useCallback(
    (el: T | null) => {
      cleanupRef.current?.()
      cleanupRef.current = null
      elRef.current = el
      if (!el) return
      const target = positions.get(storeKey)
      let raf = 0
      let tries = 0
      let restoring = !!target
      const stop = () => {
        restoring = false
        cancelAnimationFrame(raf)
      }
      const apply = () => {
        if (!target || !restoring) return
        el.scrollTo(target.x, target.y)
        const done = Math.abs(el.scrollTop - target.y) < 2 && Math.abs(el.scrollLeft - target.x) < 2
        if (!done && tries++ < 120) raf = requestAnimationFrame(apply)
        else restoring = false
      }
      apply()
      const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
      userEvents.forEach((ev) => el.addEventListener(ev, stop, { passive: true }))
      const onScroll = () => {
        if (!restoring) positions.set(storeKey, { x: el.scrollLeft, y: el.scrollTop })
      }
      el.addEventListener('scroll', onScroll, { passive: true })
      cleanupRef.current = () => {
        cancelAnimationFrame(raf)
        userEvents.forEach((ev) => el.removeEventListener(ev, stop))
        el.removeEventListener('scroll', onScroll)
      }
    },
    [storeKey],
  )

  useEffect(() => () => cleanupRef.current?.(), [])
  return ref
}
