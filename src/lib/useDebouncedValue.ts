// Typed text, settled: it follows the field `ms` after the last keystroke, and at once when it is the first value or cleared; shared by the search fields and the language filter.
import { useEffect, useState } from 'react'

/**
 * `value` after `ms` without a change. The first value is taken at once (a link with ?q= searches straight away), and
 * an empty value too (clearing a field shows its empty state without a pause).
 */
export function useDebouncedValue(value: string, ms: number): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (value === settled) return
    const id = setTimeout(() => setSettled(value), value === '' ? 0 : ms)
    return () => clearTimeout(id)
  }, [value, settled, ms])
  return value === '' ? '' : settled
}
