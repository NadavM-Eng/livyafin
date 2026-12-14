// Where the kit's hover hints go: our tooltip (data-tip) while a TipLayer is mounted, else the browser's own title, so no page loses its hint.
import { useEffect, useSyncExternalStore } from 'react'

let mounted = 0
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Called by TipLayer: counts it as mounted while it is on screen. */
export function useRegisterTipLayer(): void {
  useEffect(() => {
    mounted += 1
    listeners.forEach((l) => l())
    return () => {
      mounted -= 1
      listeners.forEach((l) => l())
    }
  }, [])
}

/** The attributes that carry `text` as a hover hint: `data-tip` under a TipLayer (admin pages today), `title` elsewhere. */
export function useTipProps(text: string | undefined): { 'data-tip'?: string; title?: string } {
  const layer = useSyncExternalStore(
    subscribe,
    () => mounted > 0,
    () => false,
  )
  if (text == null) return {}
  return layer ? { 'data-tip': text } : { title: text }
}
