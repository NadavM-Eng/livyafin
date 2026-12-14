// Pure figures for the Overview's charts (design D): plays and sign-ins of the chosen period, cut by person and library, bucketed per local day, per weekday and hour, per app, per library.
import { includesPerson, type PeopleChoice } from '../ui/peopleChoice'
import { normaliseId } from './ids'
import type { LibraryRef, PlayEvent, SignInEvent, StatsSource } from './statsTypes'
import { addDays, localDay, periodStart } from '../ui/calendar'

export interface StatsInput {
  source: StatsSource
  plays: readonly PlayEvent[]
  signIns: readonly SignInEvent[]
  /** Length of the period in local days, ending today. */
  days: number
  nowMs: number
  /** Only this person (normalised id), or everyone. */
  userId: string | null
  /** Several people (or everyone but some); when given it replaces `userId`. */
  people?: PeopleChoice
  /** Only this library, or all. */
  libraryId: string | null
  /** The library an item belongs to: an id, null when in none of them, undefined while not known yet. */
  libraryOf: (itemId: string) => string | null | undefined
  libraries: readonly LibraryRef[]
  /** The oldest moment the events cover (UTC ms); the trend needs the whole previous period. */
  coveredFromMs: number
}

export interface DayCount {
  /** Local midnight, ms. */
  day: number
  count: number
}

export interface SignInDay {
  day: number
  ok: number
  failed: number
}

export interface Share {
  label: string
  count: number
  /** 0..100, rounded so the shares add up to 100. */
  percent: number
}

export interface LibraryBar {
  id: string
  name: string
  total: number
  /** Transcoded plays; null when the source does not know the method. */
  transcoded: number | null
}

export interface Stats {
  totalPlays: number
  /** Change against the period before, in percent; null when the previous period is not covered or had no plays. */
  trendPercent: number | null
  perDay: DayCount[]
  /** 7 rows Monday first, 24 hours each: plays started in that hour. */
  hours: number[][]
  /** The same grid in seconds watched; null when the source does not know it (the activity log). */
  hourSeconds: number[][] | null
  /** Top four apps and "Other"; empty when the source does not know the app. */
  apps: Share[]
  appsKnown: boolean
  libraries: LibraryBar[]
  methodKnown: boolean
  /** Some plays' libraries are still being looked up. */
  librariesPending: boolean
  signInsPerDay: SignInDay[]
  signInsOk: number
  signInsFailed: number
}

/** Apps named in the donut; the rest is "Other". */
export const TOP_APPS = 4
/** The label the donut uses for the rest; the view translates it. */
export const OTHER_APPS = '\u0000other'

/** Shares that add up to exactly 100 (largest remainder). */
export function percentShares(counts: readonly number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0)
  if (total <= 0) return counts.map(() => 0)
  const raw = counts.map((c) => (c / total) * 100)
  const floor = raw.map(Math.floor)
  let left = 100 - floor.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem)
  for (const { i } of order) {
    if (left <= 0) break
    floor[i] = (floor[i] ?? 0) + 1
    left--
  }
  return floor
}

export function buildStats(input: StatsInput): Stats {
  const { days, nowMs, source } = input
  const start = periodStart(nowMs, days)
  const prevStart = addDays(start, -days)
  const end = addDays(localDay(nowMs), 1)
  const user = normaliseId(input.userId)
  const people = input.people
  /** A person passes the filter (null: a failed sign-in, which has no person). */
  const keepUser = (id: string | null | undefined) => (people ? includesPerson(people, normaliseId(id)) : !user || normaliseId(id) === user)
  const lib = input.libraryId
  let librariesPending = false

  const inScope = (p: PlayEvent): boolean => {
    if (!keepUser(p.userId)) return false
    if (lib) {
      const of = p.itemId ? input.libraryOf(p.itemId) : null
      if (of === undefined) {
        librariesPending = true
        return false
      }
      if (of !== lib) return false
    }
    return true
  }

  const dayIndex = new Map<number, number>()
  const perDay: DayCount[] = []
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i)
    dayIndex.set(day, i)
    perDay.push({ day, count: 0 })
  }
  const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  const hourSeconds = source === 'plugin' ? Array.from({ length: 7 }, () => Array<number>(24).fill(0)) : null
  const appCounts = new Map<string, number>()
  const libTotals = new Map<string, { total: number; transcoded: number }>()
  const methodKnown = source === 'plugin'
  let total = 0
  let prev = 0

  for (const p of input.plays) {
    if (p.at >= end || p.at < prevStart) continue
    if (!inScope(p)) continue
    if (p.at < start) {
      prev++
      continue
    }
    total++
    const idx = dayIndex.get(localDay(p.at))
    if (idx !== undefined) perDay[idx]!.count++
    const d = new Date(p.at)
    const row = (d.getDay() + 6) % 7
    hours[row]![d.getHours()]! += 1
    if (hourSeconds) hourSeconds[row]![d.getHours()]! += Math.max(0, p.seconds ?? 0)
    if (source === 'plugin') {
      const app = p.client?.trim() || OTHER_APPS
      appCounts.set(app, (appCounts.get(app) ?? 0) + 1)
    }
    if (p.itemId) {
      const of = input.libraryOf(p.itemId)
      if (of === undefined) librariesPending = true
      else if (of) {
        const cur = libTotals.get(of) ?? { total: 0, transcoded: 0 }
        cur.total++
        if (p.method === 'transcode') cur.transcoded++
        libTotals.set(of, cur)
      }
    }
  }

  // apps: the four biggest by name, everything else (and unnamed clients) as Other
  const named = [...appCounts.entries()].filter(([k]) => k !== OTHER_APPS).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const top = named.slice(0, TOP_APPS)
  const otherCount = total - top.reduce((a, [, c]) => a + c, 0)
  const appRows = otherCount > 0 ? [...top, [OTHER_APPS, otherCount] as [string, number]] : top
  const appPercents = percentShares(appRows.map(([, c]) => c))
  const apps: Share[] = source === 'plugin' && total > 0 ? appRows.map(([label, count], i) => ({ label, count, percent: appPercents[i] ?? 0 })) : []

  const names = new Map(input.libraries.map((l) => [l.id, l.name]))
  const libraries: LibraryBar[] = [...libTotals.entries()]
    .filter(([id]) => names.has(id))
    .map(([id, v]) => ({ id, name: names.get(id) ?? id, total: v.total, transcoded: methodKnown ? v.transcoded : null }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))

  // sign-ins: a person filter keeps that person's own sign-ins; failed attempts carry no user, so they drop out then
  const signInsPerDay: SignInDay[] = perDay.map((d) => ({ day: d.day, ok: 0, failed: 0 }))
  let signInsOk = 0
  let signInsFailed = 0
  for (const s of input.signIns) {
    if (s.at < start || s.at >= end) continue
    if (!keepUser(s.failed ? null : s.userId)) continue
    const idx = dayIndex.get(localDay(s.at))
    if (idx === undefined) continue
    if (s.failed) {
      signInsPerDay[idx]!.failed++
      signInsFailed++
    } else {
      signInsPerDay[idx]!.ok++
      signInsOk++
    }
  }

  const covered = input.coveredFromMs <= prevStart
  const trendPercent = covered && prev > 0 ? Math.round(((total - prev) / prev) * 100) : null

  return {
    totalPlays: total,
    trendPercent,
    perDay,
    hours,
    hourSeconds,
    apps,
    appsKnown: source === 'plugin',
    libraries,
    methodKnown,
    librariesPending,
    signInsPerDay,
    signInsOk,
    signInsFailed,
  }
}

/** A round axis top at or above `v` (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten), at least 1. */
export function niceMax(v: number): number {
  if (!(v > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p
  return 10 * p
}
