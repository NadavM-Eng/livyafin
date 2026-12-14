// A hook that says whether the page is shown (its tab in front, the window not minimised), for timers that only feed what a person sees.
import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/** False while the page is hidden. */
export function usePageShown(): boolean {
  return useSyncExternalStore(subscribe, () => !document.hidden)
}
