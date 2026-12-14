// The browser's media queries, read once or followed by a hook: reduced motion, hover, the scroll behaviour to use, any query; without matchMedia (jsdom) each reads its fallback.
import { useCallback, useSyncExternalStore } from 'react'

/** Whether `query` matches now; `fallback` where there is no matchMedia (jsdom). */
export function mediaMatches(query: string, fallback = false): boolean {
  return typeof matchMedia === 'function' ? matchMedia(query).matches : fallback
}

/** Whether `query` matches, re-rendering when that changes; `fallback` is the value without matchMedia. */
export function useMediaQuery(query: string, fallback = false): boolean {
  // a stable subscribe: a new function on every render would make React unsubscribe and subscribe again each time
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof matchMedia !== 'function') return () => {}
      const mq = matchMedia(query)
      // test stubs may leave the listener methods out
      mq.addEventListener?.('change', onChange)
      return () => mq.removeEventListener?.('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => mediaMatches(query, fallback), () => fallback)
}

export const prefersReducedMotion = (): boolean => mediaMatches('(prefers-reduced-motion: reduce)')

/** 'auto' under reduced motion, else 'smooth' (also where there is no matchMedia). */
export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth')

/** No pointer can hover: a touch screen. `(hover: hover)` is `!noHover()`, the feature has only the two values. */
export const noHover = (): boolean => mediaMatches('(hover: none)')
