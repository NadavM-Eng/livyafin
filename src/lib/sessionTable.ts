// A table of the newest rows kept in memory and written to sessionStorage only when the page is hidden or left, so a reload of the tab finds it without a write on every change.

/**
 * The newest `max` rows (by last `set`), read and changed in memory. The stored copy is written at `pagehide` and when
 * the tab is hidden, the moments before a reload or a closed tab; only a crash loses the last changes.
 */
export function sessionTable<T>(storageKey: string, max: number) {
  let rows: Record<string, T> | null = null
  let changed = false
  const all = (): Record<string, T> => {
    if (rows) return rows
    try {
      rows = (JSON.parse(sessionStorage.getItem(storageKey) ?? '{}') as Record<string, T> | null) ?? {}
    } catch {
      rows = {}
    }
    return rows
  }
  const store = () => {
    if (!changed) return
    changed = false
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(rows))
    } catch {
      // storage full or blocked: the table still works until the page is reloaded
    }
  }
  let listening = false
  return {
    get: (key: string): T | undefined => all()[key],
    set(key: string, value: T) {
      const t = all()
      delete t[key]
      t[key] = value
      const keys = Object.keys(t)
      for (let i = 0; i < keys.length - max; i++) delete t[keys[i]]
      changed = true
      if (listening) return
      listening = true
      window.addEventListener('pagehide', store)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) store()
      })
    },
  }
}
