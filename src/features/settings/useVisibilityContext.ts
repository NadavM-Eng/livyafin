import { usePrefsStore } from '../../stores/preferences'
import { useMediaQuery } from '../../lib/media'
import type { VisibilityContext } from '../common/prefModel'

const HDR_QUERY = '(dynamic-range: high)'

/** The display currently reports HDR (re-renders when the window moves to another screen). */
export function useHdrDisplay(): boolean {
  return useMediaQuery(HDR_QUERY)
}

/** Inputs of the row visibility rules, re-evaluated on every preference change like upstream. */
export function useVisibilityContext(hdrPage = false): VisibilityContext {
  const prefs = usePrefsStore((s) => s.values)
  const hdrDisplay = useHdrDisplay()
  // BuildConfig.DISCOVER_ENABLED: the web build always offers the Seerr integration row.
  return { prefs, discover: true, hdrDisplay, hdrPage }
}
