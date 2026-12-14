import type { ActivityLogEntry } from '@jellyfin/sdk/lib/generated-client/models'
import { describe, expect, it } from 'vitest'
import { logReader, mergeLog, type LogPage } from './activityLog'
import { activityReadDelay, ACTIVITY_READ_GAP_MS } from './useReadAgainOnActivity'

const MIN = 60_000
const row = (id: number, atMin: number): ActivityLogEntry => ({ Id: id, Date: new Date(atMin * MIN).toISOString(), Type: 'X' })

/** A fake server log (newest first) that records every page asked for. */
function fakeLog(rows: ActivityLogEntry[]) {
  const asked: { startIndex: number; minDate: string }[] = []
  // newest first, so the rows from minDate on are a prefix: found by halving, not by reading all 60,000 per page
  const times = rows.map((r) => Date.parse(r.Date!))
  const page: LogPage = async (startIndex, limit, minDate) => {
    asked.push({ startIndex, minDate })
    const from = Date.parse(minDate)
    let total = 0
    for (let hi = times.length; total < hi; ) {
      const mid = (total + hi) >> 1
      if (times[mid]! >= from) total = mid + 1
      else hi = mid
    }
    return { items: rows.slice(startIndex, Math.min(startIndex + limit, total)), total }
  }
  return { rows, asked, page }
}

describe('logReader', () => {
  it('reads the window once, then only from the newest row held, and adds what is new', async () => {
    const log = fakeLog([row(3, 30), row(2, 20), row(1, 10)])
    let now = 100 * MIN
    const read = logReader(log.page, () => now)
    expect((await read(15 * MIN)).entries.map((e) => e.Id)).toEqual([3, 2])
    log.rows.unshift(row(4, 40))
    now += 10_000
    expect((await read(15 * MIN)).entries.map((e) => e.Id)).toEqual([4, 3, 2])
    // the second read starts just before the newest row held (30 min), not at the window
    expect(log.asked.map((a) => Date.parse(a.minDate))).toEqual([15 * MIN, 30 * MIN - 5_000])
  })

  it('reads only past the rows it holds for an older window, and a narrower one from what is held', async () => {
    const log = fakeLog([row(3, 30), row(2, 20), row(1, 10)])
    let now = 100 * MIN
    const read = logReader(log.page, () => now)
    await read(25 * MIN)
    expect((await read(5 * MIN)).entries.map((e) => e.Id)).toEqual([3, 2, 1])
    now += 10_000
    expect((await read(20 * MIN)).entries.map((e) => e.Id)).toEqual([3, 2])
    // the older window starts after the one row held; the narrower one only asks what is new
    expect(log.asked).toEqual([
      { startIndex: 0, minDate: new Date(25 * MIN).toISOString() },
      { startIndex: 1, minDate: new Date(5 * MIN).toISOString() },
      { startIndex: 0, minDate: new Date(30 * MIN - 5_000).toISOString() },
    ])
  })

  it('shares one read between pages asking at the same moment', async () => {
    const log = fakeLog([row(1, 10)])
    const read = logReader(log.page, () => 100 * MIN)
    await Promise.all([read(5 * MIN), read(5 * MIN), read(8 * MIN)])
    expect(log.asked).toHaveLength(1)
  })

  it('says partial only when the cut reaches into the window asked for', async () => {
    const rows = Array.from({ length: 60_001 }, (_, i) => row(60_001 - i, 60_001 - i))
    const read = logReader(fakeLog(rows).page, () => 100_000 * MIN)
    const all = await read(0)
    expect(all.entries).toHaveLength(60_000)
    expect(all.partial).toBe(true)
    expect((await read(50_000 * MIN)).partial).toBe(false)
  })
})

describe('logReader while rows arrive', () => {
  it('keeps each row once when a new row pushes an old one onto the next page, and then misses none further back', async () => {
    const rows = Array.from({ length: 1500 }, (_, i) => row(1500 - i, 1500 - i))
    let added = false
    const page: LogPage = async (startIndex, limit, minDate) => {
      // a row is written between the first and the second page
      if (startIndex > 0 && !added) {
        rows.unshift(row(2000, 2000))
        added = true
      }
      const match = rows.filter((r) => Date.parse(r.Date!) >= Date.parse(minDate))
      return { items: match.slice(startIndex, startIndex + limit), total: match.length }
    }
    let now = 100_000 * MIN
    const read = logReader(page, () => now)
    const first = await read(500 * MIN)
    expect(new Set(first.entries.map((e) => e.Id)).size).toBe(first.entries.length)
    now += 10_000
    const wider = await read(1 * MIN)
    expect(wider.entries).toHaveLength(1501)
    expect(new Set(wider.entries.map((e) => e.Id)).size).toBe(1501)
  })
})

describe('mergeLog', () => {
  it('keeps the newer run first and drops repeats', () => {
    expect(mergeLog([row(3, 30), row(2, 20)], [row(2, 20), row(1, 10)]).map((e) => e.Id)).toEqual([3, 2, 1])
  })
})

describe('activityReadDelay', () => {
  it('waits for a minute after the last read, and ignores activity older than it', () => {
    expect(activityReadDelay(0, 1000, 2000)).toBeNull()
    expect(activityReadDelay(10_000, 50_000, 60_000)).toBeNull()
    expect(activityReadDelay(70_000, 60_000, 75_000)).toBe(60_000 + ACTIVITY_READ_GAP_MS - 75_000)
    expect(activityReadDelay(200_000, 60_000, 200_000)).toBe(0)
    // activity just before the answer arrived may not be in it
    expect(activityReadDelay(59_000, 60_000, 61_000)).toBe(59_000)
  })
})
