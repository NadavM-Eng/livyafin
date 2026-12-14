// The user's chosen quick actions, saved in this browser per server and user (localStorage), with the pure parsing of what was saved.
import { useCallback } from 'react'
import { createPerUserStore, parseSavedMap } from '../ui/perUserStore'

/** Anything that is not a list of strings is ignored. */
const clean = (value: unknown): string[] | null => (Array.isArray(value) && value.every((v) => typeof v === 'string') ? (value as string[]) : null)

export const parseSavedQuickActions = (raw: string | null): Record<string, string[]> => parseSavedMap(raw, clean)

const useSaved = createPerUserStore('wholphin.admin.quickActions.v1', clean)

/** The saved ids of the signed-in user (undefined: nothing chosen yet) and the function that saves a new choice. */
export function useSavedQuickActions(): [string[] | undefined, (ids: string[]) => void] {
  const [saved, update] = useSaved()
  const save = useCallback((ids: string[]) => update(() => ids), [update])
  return [saved, save]
}
