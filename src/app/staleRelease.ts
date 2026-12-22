// A tab opened before a new release: its next lazy page or stylesheet is a file that release removed, so the page reloads once (same address) into the new release instead of showing an error.

/** When this tab last reloaded for a new release (sessionStorage: it survives the reload, not the tab). */
const KEY = 'wholphin.reloadedForRelease'
/** A second failure this soon after such a reload is a real error: the error screen with Reload shows it. */
const GUARD_MS = 10_000

let pending = false

/**
 * Reloads the page once for a newer release, unless this tab already did within the guard time (no loop). True while
 * that reload is under way, so the error that set it off shows nothing; false: show the error.
 */
export function reloadForNewRelease(now = Date.now(), storage: Storage = sessionStorage, reload = () => location.reload()): boolean {
  if (pending) return true
  // offline, the file is not gone: a reload would only show the browser's own "no connection" page
  if (navigator.onLine === false) return false
  try {
    const last = Number(storage.getItem(KEY)) || 0
    if (now - last >= 0 && now - last < GUARD_MS) return false
    storage.setItem(KEY, String(now))
  } catch {
    // no storage (a locked-down browser): no guard, so no reload either
    return false
  }
  pending = true
  reload()
  return true
}

/** A lazy page's script or a stylesheet that is no longer there (Vite's and each engine's wording). */
export function isStaleAssetError(error: unknown): boolean {
  return error instanceof Error && /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(error.message)
}

/** Something is playing: a failed prefetch (the drawer's Settings) must not end it; a page opened still reloads. */
const playing = () => Array.from(document.querySelectorAll('video, audio')).some((m) => !(m as HTMLMediaElement).paused)

/**
 * Vite's own event for a lazy script or stylesheet that failed to load (vite.dev/guide/build: load error handling).
 * While the router is still loading a page the address is the old page's, so the reload is left to the route's error
 * screen, which draws once the router has moved to the page asked for: the reload then lands there.
 */
export function installStaleReleaseReload(navigating: () => boolean) {
  window.addEventListener('vite:preloadError', () => {
    if (!navigating() && !playing()) reloadForNewRelease()
  })
}
