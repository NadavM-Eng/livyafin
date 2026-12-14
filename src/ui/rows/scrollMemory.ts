// Scroll offsets of rows and grids per `restoreKey`, kept for the life of the tab so Back restores a row's or grid's position.
import { sessionTable } from '../../lib/sessionTable'

/** In memory, and in sessionStorage so a reload of the same entry works; 500 rows and grids are more than Back reaches. */
const offsets = sessionTable<number>('wholphin.rowScroll.v1', 500)

export function saveScroll(key: string, offset: number) {
  offsets.set(key, offset)
}

export function loadScroll(key: string): number | undefined {
  const v = offsets.get(key)
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}
