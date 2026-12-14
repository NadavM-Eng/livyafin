// Local midnight of today, which moves on by itself when the day changes and is read again when the page is shown again (a timer may sleep with the computer).
import { useEffect, useState } from 'react'
import { addDays, startOfDay } from './localDay'
import { usePageShown } from './usePageShown'

export function useToday(): Date {
  const [today, setToday] = useState(() => startOfDay(new Date()))
  const shown = usePageShown()
  useEffect(() => {
    if (!shown) return
    // the same day keeps the same Date, so nothing renders again
    const check = () => setToday((day) => (startOfDay(new Date()).getTime() === day.getTime() ? day : startOfDay(new Date())))
    check()
    // a second past the next midnight; timers may run late in a background tab, which only delays the change
    const id = window.setTimeout(check, Math.max(1000, addDays(today, 1).getTime() - Date.now() + 1000))
    return () => window.clearTimeout(id)
  }, [today, shown])
  return today
}
