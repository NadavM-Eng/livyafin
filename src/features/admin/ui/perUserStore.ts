// One admin choice kept in this browser per server and user (a localStorage map keyed "server:user"), with the guarded reading of what was saved; the display menu, quick actions and table columns are built on it.
import { useCallback } from 'react'
import { create } from 'zustand'
import { useSession } from '../../../api/session'

export const userStoreKey = (serverId: string, userId: string): string => `${serverId}:${userId}`

/** The saved map from its JSON text: entries `clean` rejects (null) are dropped, and no saved key can reach Object.prototype. */
export function parseSavedMap<T>(raw: string | null, clean: (value: unknown) => T | null): Record<string, T> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const out: Record<string, T> = Object.create(null)
    for (const [key, value] of Object.entries(parsed)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue
      const entry = clean(value)
      if (entry !== null) out[key] = entry
    }
    return out
  } catch {
    return {}
  }
}

/**
 * A hook for one value per signed-in user saved under `storageKey`: the user's value (undefined until chosen) and an
 * update that receives the current value and returns the next one (nothing happens while signed out).
 */
export function createPerUserStore<T>(storageKey: string, clean: (value: unknown) => T | null) {
  const load = (): Record<string, T> => {
    try {
      return parseSavedMap(localStorage.getItem(storageKey), clean)
    } catch {
      return {}
    }
  }
  const useStore = create<{ byUser: Record<string, T> }>()(() => ({ byUser: load() }))
  const save = (user: string, value: T) => {
    const byUser = { ...useStore.getState().byUser, [user]: value }
    useStore.setState({ byUser })
    try {
      localStorage.setItem(storageKey, JSON.stringify(byUser))
    } catch {
      // private mode or full storage: the choice lasts until the page is closed
    }
  }
  return function usePerUser(): [T | undefined, (next: (current: T | undefined) => T) => void] {
    const session = useSession()
    const user = session ? userStoreKey(session.server.id, session.user.id) : ''
    const value = useStore((s) => (user ? s.byUser[user] : undefined))
    const update = useCallback(
      (next: (current: T | undefined) => T) => {
        if (user) save(user, next(useStore.getState().byUser[user]))
      },
      [user],
    )
    return [value, update]
  }
}
