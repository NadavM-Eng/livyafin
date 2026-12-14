import type { GridColumns } from '../../ui'
import { useMediaQuery } from '../../lib/media'

const WIDE_QUERY = '(min-width: 900px)'

/** CardGrid defaults (columns 6, spacing 16dp); narrow windows reflow instead of squeezing six posters. */
export function useGridColumns(): GridColumns {
  const wide = useMediaQuery(WIDE_QUERY, true)
  return wide ? { kind: 'fixed', columns: 6 } : { kind: 'auto', minCardWidth: 104 }
}
