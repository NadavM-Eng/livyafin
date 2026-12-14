// The admin panel's one copy of the server's activity log: read once from the oldest moment a page asks for, then only the rows newer than the newest one held.
import type { Api } from '@jellyfin/sdk'
import type { ActivityLogEntry } from '@jellyfin/sdk/lib/generated-client/models'
import { getSystemApi } from '@jellyfin/sdk/lib/utils/api/system-api'
import { LOG_PAGE } from './playStats'

/** The most rows one read takes (a busy server's log is cut there). */
export const LOG_MAX_ROWS = 60_000
/** Rows this close before the newest one held are asked for again: two rows can share a moment, and the ids tell them apart. */
const OVERLAP_MS = 5_000
/** A read this soon after the last one returns what is held, so the pages that refetch together share one request. */
const FRESH_MS = 1_000

export interface LogRead {
  /** Newest first. */
  entries: ActivityLogEntry[]
  /** The log was longer than `LOG_MAX_ROWS`: the oldest part of the period may be missing. */
  partial: boolean
}

/** One page of the log from `minDate` on, newest first, and how many rows match in all. */
export type LogPage = (startIndex: number, limit: number, minDate: string) => Promise<{ items: ActivityLogEntry[]; total: number }>

const atOf = (e: ActivityLogEntry) => (e.Date ? Date.parse(e.Date) : Number.NaN)

/** The rows from `fromMs` on, newest first, skipping the `skip` newest (already held); at most `LOG_MAX_ROWS` in all. */
async function readFrom(page: LogPage, fromMs: number, skip = 0): Promise<LogRead> {
  const minDate = new Date(fromMs).toISOString()
  const entries: ActivityLogEntry[] = []
  // rows written while the pages are read push older rows onto the next page: keep each row once (security review)
  const ids = new Set<number | undefined>()
  let at = skip
  for (;;) {
    if (at >= LOG_MAX_ROWS) return { entries, partial: true }
    const { items, total } = await page(at, LOG_PAGE, minDate)
    at += items.length
    for (const e of items) {
      if (ids.has(e.Id)) continue
      ids.add(e.Id)
      entries.push(e)
    }
    if (items.length === 0 || at >= total) return { entries, partial: false }
  }
}

/** Two runs of the log, both newest first and `newer` wholly before `older`, as one list without repeats. */
export function mergeLog(newer: readonly ActivityLogEntry[], older: readonly ActivityLogEntry[]): ActivityLogEntry[] {
  const ids = new Set(newer.map((e) => e.Id))
  return [...newer, ...older.filter((e) => !ids.has(e.Id))]
}

/**
 * A reader over `page` that keeps what it read. A window older than the one held is read whole; otherwise only the rows
 * from the newest held on are asked for. Reads run one after another, so pages refreshing together share them.
 */
export function logReader(page: LogPage, now: () => number = Date.now): (fromMs: number) => Promise<LogRead> {
  let held: { fromMs: number; entries: ActivityLogEntry[]; partial: boolean; readAt: number } | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const step = async (fromMs: number): Promise<LogRead> => {
    if (!held) {
      held = { fromMs, ...(await readFrom(page, fromMs)), readAt: now() }
    } else if (now() - held.readAt >= FRESH_MS) {
      const newest = atOf(held.entries[0] ?? {})
      const fresh = await readFrom(page, Number.isFinite(newest) ? newest - OVERLAP_MS : held.fromMs)
      // more new rows than one read takes would leave a hole: start again from the newest ones
      held = fresh.partial
        ? { fromMs: held.fromMs, ...fresh, readAt: now() }
        : { ...held, entries: mergeLog(fresh.entries, held.entries), readAt: now() }
    }
    if (fromMs < held.fromMs) {
      // an older window: the newer rows are all held, so read on past them (a cut log has nothing more to give)
      const older = held.partial ? { entries: [], partial: true } : await readFrom(page, fromMs, held.entries.length)
      held = { ...held, fromMs, entries: mergeLog(held.entries, older.entries), partial: older.partial }
    }
    const entries = held.entries.filter((e) => atOf(e) >= fromMs)
    const oldest = atOf(held.entries[held.entries.length - 1] ?? {})
    return { entries, partial: held.partial && !(oldest <= fromMs) }
  }
  return (fromMs) => {
    const run = queue.then(() => step(fromMs))
    queue = run.catch(() => undefined)
    return run
  }
}

const readers = new WeakMap<Api, (fromMs: number) => Promise<LogRead>>()

/** Every activity log row from `fromMs` on, newest first (10.11 filters by nothing else), from the panel's one copy. */
export function readActivityLog(api: Api, fromMs: number): Promise<LogRead> {
  let read = readers.get(api)
  if (!read) {
    read = logReader(async (startIndex, limit, minDate) => {
      const res = (await getSystemApi(api).getLogEntries({ startIndex, limit, minDate })).data
      return { items: res.Items ?? [], total: res.TotalRecordCount ?? 0 }
    })
    readers.set(api, read)
  }
  return read(fromMs)
}

/** Lets the copy go when the admin panel is left; the next admin page reads the log afresh. */
export function forgetActivityLog(api: Api): void {
  readers.delete(api)
}
