// A hook that turns true once a delay has passed since the component appeared, for spinners and skeletons that quick answers never show.
import { useEffect, useState } from 'react'

/** False until `ms` have passed since the first render; true at once when `ms` <= 0. */
export function useAfter(ms: number): boolean {
  const [done, setDone] = useState(ms <= 0)
  useEffect(() => {
    if (ms <= 0) return
    const id = window.setTimeout(() => setDone(true), ms)
    return () => window.clearTimeout(id)
  }, [ms])
  return done
}
