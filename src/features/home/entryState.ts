// Small per-history-entry memory (sessionStorage), so Back restores what the TV app keeps in
// `rememberSaveable` (the focused row/column of Home, for example).
import { sessionTable } from '../../lib/sessionTable'

/** The 50 most recently saved entries. */
const entries = sessionTable<unknown>('wholphin.entry.v2', 50)

export function loadEntryState<T>(key: string): T | null {
  return (entries.get(key) as T | undefined) ?? null
}

export function saveEntryState(key: string, value: unknown): void {
  entries.set(key, value)
}
