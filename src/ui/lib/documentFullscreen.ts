// Fullscreen of the whole page (not one element), for the player and the photo slideshow: the state, a toggle, and leaving it when the screen closes.
import { useEffect, useState } from 'react'

/** Whether the page is fullscreen now; leaving the screen that uses it leaves fullscreen too. */
export function useDocumentFullscreen(): boolean {
  const [active, setActive] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement)
  useEffect(() => {
    const on = () => setActive(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => {
      document.removeEventListener('fullscreenchange', on)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    }
  }, [])
  return active
}

/** Leaves fullscreen, or makes the page fullscreen without the browser's navigation bar; true once it entered. */
export async function toggleDocumentFullscreen(): Promise<boolean> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
      return false
    }
    if (!document.documentElement.requestFullscreen) return false
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    return true
  } catch {
    return false
  }
}
