// A hook that returns the current time and moves it on every `intervalMs` while the page is shown, so clocks and relative times ("2 minutes ago") stay true without reading the clock while rendering.
import { useEffect, useRef, useState } from 'react'
import { usePageShown } from './usePageShown'

const nowIn = (stepMs: number) => Math.floor(Date.now() / stepMs) * stepMs

/**
 * The current time, read again every `intervalMs` while the page is shown, and at once when it is shown again.
 * `stepMs` rounds it down (60_000: to the minute), so a text that shows only the minute renders once a minute.
 */
export function useNow(intervalMs: number, stepMs = 1): number {
  const [now, setNow] = useState(() => nowIn(stepMs))
  const shown = usePageShown()
  const missed = useRef(false)
  useEffect(() => {
    if (!shown) {
      missed.current = true
      return
    }
    const tick = () => setNow(nowIn(stepMs))
    if (missed.current) tick()
    missed.current = false
    const id = window.setInterval(tick, intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs, stepMs, shown])
  return now
}
