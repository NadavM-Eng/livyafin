// Reads the plays and sign-ins behind the Overview's charts: the Playback Reporting plugin's table through fixed read-only SELECTs when it is installed, otherwise the core activity log; sign-ins always from the activity log.
import type { Api } from '@jellyfin/sdk'
import type { ActivityLogEntry, PluginInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api'
import { getSystemApi } from '@jellyfin/sdk/lib/utils/api/system-api'
import { getItemsByIds } from '../../../api/library/getItemsByIds'
import { rawRequest } from '../../../api/raw'
import { APP_NAME } from '../../../lib/buildInfo'
import { normaliseId } from './ids'
import type { PlayEvent, SignInEvent } from './statsTypes'
import { DAY_MS } from '../ui/calendar'

/** The plugin's id in the official repository (a `PluginInfo.Id` may carry dashes). */
export const PLAYBACK_REPORTING_ID = '5c53438191a343cb907a35aa02eb9d2c'

/** True when Playback Reporting is installed and loaded; undefined while the plugin list is not known. */
export function playbackReportingActive(plugins: readonly PluginInfo[] | undefined): boolean | undefined {
  if (!plugins) return undefined
  return plugins.some((p) => normaliseId(p.Id) === PLAYBACK_REPORTING_ID && p.Status === 'Active')
}

// ---------------------------------------------------------------------------------------------
// The plugin's own SQL endpoint runs ANY statement it is given (writes included). Every statement is a fixed SELECT.
// The values in it are a timestamp this file formats itself and checks against a strict pattern, and outside text
// (a device's name or app, as clients name them) only through `sqlText` below, which writes it as code point digits.

const LOCAL_STAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/

/** Seconds the server's local clock is ahead of UTC (the plugin writes its times in the server's local time). */
export const OFFSET_QUERY = "SELECT strftime('%s','now','localtime') - strftime('%s','now')"

/** The plays from `sinceLocal` on (server local time, `YYYY-MM-DD HH:MM:SS`), oldest first. */
export function playsQuery(sinceLocal: string): string {
  if (!LOCAL_STAMP.test(sinceLocal)) throw new Error('playsQuery: bad timestamp')
  return `SELECT DateCreated, UserId, ItemId, ClientName, PlaybackMethod, PlayDuration FROM PlaybackActivity WHERE DateCreated >= '${sinceLocal}' ORDER BY DateCreated`
}

/** A statement is sent only when it is one SELECT (no second statement, no comment). */
export function isReadOnlySelect(sql: string): boolean {
  return /^SELECT\s/i.test(sql) && !/;|--|\/\*/.test(sql) && !/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|DETACH|PRAGMA|VACUUM)\b/i.test(sql)
}

/** Outside text as SQLite `char(code points)`, the one way it enters a statement: only digits reach it, so the text can neither end a string nor trip `isReadOnlySelect`. */
export const sqlText = (s: string): string => (s ? `char(${Array.from(s, (c) => c.codePointAt(0)).join(',')})` : "''")

/** `ms` (UTC) as the server's local wall clock text, given its offset in seconds. */
export function toServerLocal(ms: number, offsetSeconds: number): string {
  return new Date(ms + offsetSeconds * 1000).toISOString().slice(0, 19).replace('T', ' ')
}

/** "2025-01-15 01:37:20.4816723" in server local time → UTC ms; NaN when it does not parse. */
export function fromServerLocal(text: string, offsetSeconds: number): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(text)
  if (!m) return Number.NaN
  const [, y, mo, d, h, mi, s] = m.map(Number) as [number, number, number, number, number, number, number]
  return Date.UTC(y, mo - 1, d, h, mi, s) - offsetSeconds * 1000
}

/** `PlaybackMethod` as the plugin stores it: "DirectPlay", "DirectStream" or "Transcode (v:direct a:aac)". */
export function methodOf(text: string | null | undefined): PlayEvent['method'] {
  if (!text) return null
  if (/^transcode/i.test(text)) return 'transcode'
  if (/^direct/i.test(text)) return 'direct'
  return null
}

export interface CustomQueryResult {
  colums?: string[]
  results?: (string | null)[][]
  message?: string
}

/** Sends one statement that `isReadOnlySelect` passes; anything else is refused before it leaves. */
export async function select(api: Api, sql: string): Promise<CustomQueryResult> {
  if (!isReadOnlySelect(sql)) throw new Error('Refusing a statement that is not a single SELECT')
  const res = await rawRequest<CustomQueryResult>(api, {
    method: 'POST',
    url: '/user_usage_stats/submit_custom_query',
    data: { CustomQueryString: sql, ReplaceUserId: false },
    contentType: 'application/json',
  })
  return res.data
}

/** The app's old name in plays and devices from before the rename: counted as the app it is now (owner, 2026-12-13). */
const OLD_APP_NAMES = new Set(['Wholphin Web'])

/** A client name as the charts and filters show it: ours under its current name, whatever it was called then. */
export const appName = (client: string | null | undefined): string | null => (client && OLD_APP_NAMES.has(client) ? APP_NAME : client || null)

/** Every `ClientName` that `appName` shows as `appName(app)` (none as ''): our app's old names count as its current one. */
export const clientNamesOf = (app: string | null | undefined): string[] => {
  const shown = appName(app)
  return shown === APP_NAME ? [APP_NAME, ...OLD_APP_NAMES] : [shown ?? '']
}

/** Rows of `playsQuery` → plays; rows whose time does not parse are skipped. */
export function pluginRowsToPlays(rows: readonly (readonly (string | null)[])[], offsetSeconds: number): PlayEvent[] {
  const out: PlayEvent[] = []
  for (const r of rows) {
    const at = fromServerLocal(r[0] ?? '', offsetSeconds)
    if (!Number.isFinite(at)) continue
    const seconds = Number(r[5])
    out.push({
      at,
      userId: normaliseId(r[1]),
      itemId: normaliseId(r[2]),
      client: appName(r[3]),
      method: methodOf(r[4]),
      seconds: Number.isFinite(seconds) ? seconds : null,
    })
  }
  return out
}

/** Seconds the server's clock is ahead of UTC, as its database sees it (0 when the answer is odd). */
export async function readServerOffset(api: Api): Promise<number> {
  const off = Number((await select(api, OFFSET_QUERY)).results?.[0]?.[0] ?? 0)
  return Number.isFinite(off) ? off : 0
}

/** The plugin's plays from `sinceMs` on. */
export async function readPluginPlays(api: Api, sinceMs: number): Promise<PlayEvent[]> {
  const offset = await readServerOffset(api)
  const rows = (await select(api, playsQuery(toServerLocal(sinceMs, offset)))).results ?? []
  return pluginRowsToPlays(rows, offset)
}

/** Activity log page size. */
export const LOG_PAGE = 1000

export const PLAY_TYPES = new Set(['VideoPlayback', 'AudioPlayback'])

/** Activity log rows → plays (a play's start; a resume starts again) and sign-ins (failed ones carry no user). */
export function activityToEvents(entries: readonly ActivityLogEntry[]): { plays: PlayEvent[]; signIns: SignInEvent[] } {
  const plays: PlayEvent[] = []
  const signIns: SignInEvent[] = []
  for (const e of entries) {
    const at = e.Date ? Date.parse(e.Date) : Number.NaN
    if (!Number.isFinite(at)) continue
    if (e.Type && PLAY_TYPES.has(e.Type)) {
      plays.push({ at, userId: normaliseId(e.UserId), itemId: normaliseId(e.ItemId), client: null, method: null, seconds: null })
    } else if (e.Type === 'AuthenticationSucceeded') {
      signIns.push({ at, userId: normaliseId(e.UserId), failed: false })
    } else if (e.Type === 'AuthenticationFailed') {
      signIns.push({ at, userId: null, failed: true })
    }
  }
  return { plays, signIns }
}

/** How many days back the source keeps data: the plugin's `MaxDataAge` (months, -1 for ever), the server's activity log retention. Null: for ever. */
export async function readRetentionDays(api: Api, plugin: boolean): Promise<number | null> {
  try {
    if (plugin) {
      const cfg = (await getSystemApi(api).getNamedConfiguration({ key: 'playback_reporting' })).data as unknown as { MaxDataAge?: number }
      const months = cfg?.MaxDataAge
      if (typeof months !== 'number' || months < 0) return null
      return months * 30
    }
    const days = (await getSystemApi(api).getConfiguration()).data.ActivityLogRetentionDays
    return typeof days === 'number' && days > 0 ? days : null
  } catch {
    // unknown retention: read only the period itself, so no trend is claimed
    return 0
  }
}

/**
 * Start of the window to read: the period plus the period before it (`prevStartMs`, counted in calendar days, so a
 * daylight-saving change inside it does not cut its first hour), as far as the source keeps data.
 */
export function readWindowStart(periodStartMs: number, prevStartMs: number, retentionDays: number | null, nowMs: number): number {
  const wanted = prevStartMs
  if (retentionDays === null) return wanted
  return Math.min(periodStartMs, Math.max(wanted, nowMs - retentionDays * DAY_MS))
}

const IDS_PER_REQUEST = 80
/** Ancestor requests in flight at once. */
const ANCESTOR_READS = 6

/** What the library lookup asks the server; tests give a fake. */
export interface LibraryLookup {
  /** The items of `ids` (80 per request), wherever they are, each with the series or album it belongs to (null for a film or a photo). */
  items: (ids: readonly string[]) => Promise<{ id: string; groupId: string | null }[]>
  /** The ids of an item's folders up to the root, its library among them. */
  ancestors: (id: string) => Promise<string[]>
}

export function libraryLookup(api: Api, userId: string): LibraryLookup {
  return {
    items: async (ids) =>
      (await getItemsByIds(api, ids, { userId, enableImages: false, enableUserData: false, enableTotalRecordCount: false }, { chunk: IDS_PER_REQUEST })).map((item) => ({
        id: normaliseId(item.Id) ?? '',
        groupId: normaliseId(item.SeriesId) ?? normaliseId(item.AlbumId),
      })),
    ancestors: async (id) => ((await getLibraryApi(api).getAncestors({ itemId: id, userId })).data ?? []).map((a) => normaliseId(a.Id) ?? ''),
  }
}

/**
 * Which library each item is in. `/Items` ignores `parentId` when it is given `ids` (10.11: each library's request
 * returned every played item, so the first library to answer took all the plays), so the library comes from the
 * ancestors: one items request per 80 ids for each one's series or album, then one ancestors request per series, album
 * or single item. `known` is filled in place and keeps earlier answers; an item found in no library is null.
 */
export async function mapItemsToLibraries(lookup: LibraryLookup, libraryIds: readonly string[], itemIds: readonly string[], known: Map<string, string | null>): Promise<void> {
  const libraries = new Set(libraryIds)
  const todo = itemIds.filter((id) => !known.has(id))
  const groupOf = new Map<string, string>()
  for (const item of await lookup.items(todo)) groupOf.set(item.id, item.groupId ?? item.id)
  const groups = [...new Set(groupOf.values())]
  const libraryOfGroup = new Map<string, string | null>()
  for (let i = 0; i < groups.length; i += ANCESTOR_READS) {
    await Promise.all(
      groups.slice(i, i + ANCESTOR_READS).map(async (g) => {
        // a title removed since it was played has no ancestors: it counts in no library
        const ancestors = await lookup.ancestors(g).catch(() => [])
        libraryOfGroup.set(g, ancestors.find((a) => libraries.has(a)) ?? null)
      }),
    )
  }
  for (const id of todo) {
    const g = groupOf.get(id)
    known.set(id, g ? (libraryOfGroup.get(g) ?? null) : null)
  }
}
