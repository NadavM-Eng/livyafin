// Each admin table's column choices (order, hidden, widths, sort), saved in this browser per server, user and table (localStorage), with the parsing of what was saved.
import { useCallback } from 'react'
import type { TablePrefs } from './dataTableModel'
import { createPerUserStore, parseSavedMap } from './perUserStore'

const strings = (v: unknown): string[] | undefined => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined)

/** One table's saved choices; anything malformed is dropped. */
export function parsePrefs(v: unknown): TablePrefs {
  if (typeof v !== 'object' || v === null) return {}
  const o = v as Record<string, unknown>
  const out: TablePrefs = {}
  const order = strings(o.order)
  const hidden = strings(o.hidden)
  const shown = strings(o.shown)
  if (order) out.order = order
  if (hidden) out.hidden = hidden
  if (shown) out.shown = shown
  if (typeof o.widths === 'object' && o.widths !== null) {
    const widths: Record<string, number> = Object.create(null)
    for (const [k, w] of Object.entries(o.widths)) if (typeof w === 'number' && Number.isFinite(w) && k !== '__proto__') widths[k] = w
    out.widths = widths
  }
  const sort = o.sort as { id?: unknown; desc?: unknown } | null | undefined
  if (sort && typeof sort.id === 'string' && typeof sort.desc === 'boolean') out.sort = { id: sort.id, desc: sort.desc }
  return out
}

/** One person's tables: each table's choices, malformed ones emptied. */
const clean = (tables: unknown): Record<string, TablePrefs> | null => {
  if (typeof tables !== 'object' || tables === null) return null
  const out: Record<string, TablePrefs> = Object.create(null)
  for (const [id, p] of Object.entries(tables)) if (id !== '__proto__') out[id] = parsePrefs(p)
  return out
}

export const parseSavedTables = (raw: string | null): Record<string, Record<string, TablePrefs>> => parseSavedMap(raw, clean)

const useSaved = createPerUserStore('wholphin.admin.tables.v1', clean)

const EMPTY: TablePrefs = {}

/** The signed-in user's choices for one table, a setter, and a reset to the table's defaults. */
export function useTablePrefs(tableId: string): [TablePrefs, (next: TablePrefs) => void, () => void] {
  const [saved, update] = useSaved()
  const put = useCallback(
    (prefs: TablePrefs | null) =>
      update((current) => {
        const mine = { ...current }
        if (prefs) mine[tableId] = prefs
        else delete mine[tableId]
        return mine
      }),
    [update, tableId],
  )
  const set = useCallback((next: TablePrefs) => put(next), [put])
  const reset = useCallback(() => put(null), [put])
  return [saved?.[tableId] ?? EMPTY, set, reset]
}
