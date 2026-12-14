// Unit tests of the chart data readers: only single read-only SELECTs reach the plugin's SQL endpoint, server-local times convert to UTC, rows and activity entries become events, the read window.
import { describe, expect, it } from 'vitest'
import { activityPlaysQuery } from './activity'
import { activityToEvents, appName, clientNamesOf, fromServerLocal, isReadOnlySelect, mapItemsToLibraries, methodOf, OFFSET_QUERY, playbackReportingActive, playsQuery, pluginRowsToPlays, readWindowStart, toServerLocal, type LibraryLookup } from './playStats'

const DAY = 86_400_000

describe('the plugin SQL guard', () => {
  it('both statements the page sends pass; anything that writes or chains does not', () => {
    expect(isReadOnlySelect(OFFSET_QUERY)).toBe(true)
    expect(isReadOnlySelect(playsQuery('2026-11-04 00:00:00'))).toBe(true)
    for (const bad of [
      'DELETE FROM PlaybackActivity',
      "SELECT 1; DELETE FROM PlaybackActivity",
      'SELECT 1 -- x',
      'DROP TABLE PlaybackActivity',
      'SELECT * FROM x WHERE 1 /* */',
      'UPDATE PlaybackActivity SET UserId = 1',
      'select 1 union select 2; vacuum',
    ]) {
      expect(isReadOnlySelect(bad), bad).toBe(false)
    }
  })

  it("a device's name and app reach the plays query as code points only, whatever they hold", () => {
    for (const name of ["Bob's TV", 'x; DROP TABLE PlaybackActivity --', 'Replace /* me', 'טלוויזיה 📺', '']) {
      const sql = activityPlaysQuery('2026-11-04 00:00:00', { name, app: 'Wholphin Web' })
      expect(isReadOnlySelect(sql), name).toBe(true)
      expect(sql.split("'").length, name).toBe(name ? 7 : 9)
    }
    expect(activityPlaysQuery('2026-11-04 00:00:00', { name: 'Ab', app: '' })).toContain("IFNULL(DeviceName, '') = char(65,98) AND IFNULL(ClientName, '') IN ('')")
  })

  it('the timestamp in the plays query must be a plain local time', () => {
    expect(() => playsQuery("2026-11-04' OR 1=1 --")).toThrow()
    expect(() => playsQuery('2026-11-04T00:00:00Z')).toThrow()
  })
})

describe('times', () => {
  it('the plugin writes server-local time: one hour ahead converts back to UTC', () => {
    const utc = Date.UTC(2025, 0, 15, 1, 37, 20)
    expect(toServerLocal(utc, 3600)).toBe('2025-01-15 02:37:20')
    expect(fromServerLocal('2025-01-15 02:37:20.4816723', 3600)).toBe(utc)
    expect(Number.isNaN(fromServerLocal('yesterday', 0))).toBe(true)
  })

  it('the read window: period plus the one before, cut by retention, never shorter than the period', () => {
    const now = Date.UTC(2025, 0, 15)
    const start = now - 29 * DAY
    const prev = start - 30 * DAY
    expect(readWindowStart(start, prev, null, now)).toBe(prev)
    expect(readWindowStart(start, prev, 30, now)).toBe(start - DAY)
    expect(readWindowStart(start, prev, 90, now)).toBe(prev)
    expect(readWindowStart(start, prev, 0, now)).toBe(start)
  })
})

describe('rows to events', () => {
  it('plugin rows: ids normalised, method from the stored text, seconds as numbers', () => {
    const plays = pluginRowsToPlays(
      [
        ['2025-01-15 01:37:20.48', 'a1b2c3d4-0000-4000-8000-00000000c0de', 'AA', 'Wholphin Web', 'DirectPlay', '45'],
        ['2025-01-15 01:38:05', 'b6', 'BB', 'Wholphin', 'Transcode (v:direct a:aac)', 'x'],
        ['bad', 'c', 'CC', null, null, '1'],
      ],
      0,
    )
    expect(plays).toHaveLength(2)
    expect(plays[0]).toMatchObject({ userId: 'a1b2c3d400004000800000000000c0de', itemId: 'aa', client: 'Livyafin', method: 'direct', seconds: 45 })
    expect(plays[1]).toMatchObject({ method: 'transcode', seconds: null })
    expect(methodOf('DirectStream')).toBe('direct')
    expect(methodOf('na')).toBeNull()
  })

  it('activity entries: playback starts are plays, sign-ins and failed ones are sign-ins, the rest is ignored', () => {
    const e = activityToEvents([
      { Id: 1, Type: 'VideoPlayback', Date: '2025-01-15T01:00:00Z', UserId: 'U1', ItemId: 'I1' },
      { Id: 2, Type: 'AudioPlayback', Date: '2025-01-15T01:01:00Z', UserId: 'U1', ItemId: 'I2' },
      { Id: 3, Type: 'VideoPlaybackStopped', Date: '2025-01-15T01:02:00Z', UserId: 'U1' },
      { Id: 4, Type: 'AuthenticationSucceeded', Date: '2025-01-15T01:03:00Z', UserId: 'U2' },
      { Id: 5, Type: 'AuthenticationFailed', Date: '2025-01-15T01:04:00Z', UserId: '00000000000000000000000000000000' },
    ])
    expect(e.plays.map((p) => p.itemId)).toEqual(['i1', 'i2'])
    expect(e.plays[0]).toMatchObject({ client: null, method: null, seconds: null })
    expect(e.signIns).toEqual([
      { at: Date.parse('2025-01-15T01:03:00Z'), userId: 'u2', failed: false },
      { at: Date.parse('2025-01-15T01:04:00Z'), userId: null, failed: true },
    ])
  })

  it('the plugin counts only when installed and active (ids with or without dashes)', () => {
    expect(playbackReportingActive(undefined)).toBeUndefined()
    expect(playbackReportingActive([{ Id: '5c534381-91a3-43cb-907a-35aa02eb9d2c', Status: 'Active' }])).toBe(true)
    expect(playbackReportingActive([{ Id: '5c53438191a343cb907a35aa02eb9d2c', Status: 'Restart' }])).toBe(false)
    expect(playbackReportingActive([])).toBe(false)
  })
})

describe('mapItemsToLibraries', () => {
  it("puts each played title in its own library, as the server's folders say, with one read per series", async () => {
    // a server like 10.11: the items read answers every id whatever library is asked for
    const where: Record<string, { group: string | null; library: string }> = {
      ep1: { group: 'show', library: 'shows' },
      ep2: { group: 'show', library: 'shows' },
      film: { group: null, library: 'movies' },
      anime: { group: 'series', library: 'anime' },
    }
    const asked: string[] = []
    const lookup: LibraryLookup = {
      items: async (ids) => ids.filter((id) => where[id]).map((id) => ({ id, groupId: where[id]!.group })),
      ancestors: async (id) => {
        asked.push(id)
        const hit = Object.values(where).find((w) => (w.group ?? '') === id) ?? where[id]
        return hit ? ['root', hit.library] : Promise.reject(new Error('404'))
      },
    }
    const known = new Map<string, string | null>()
    await mapItemsToLibraries(lookup, ['anime', 'movies', 'shows'], ['anime', 'ep1', 'ep2', 'film', 'gone'], known)
    expect(Object.fromEntries(known)).toEqual({ anime: 'anime', ep1: 'shows', ep2: 'shows', film: 'movies', gone: null })
    expect(asked.sort()).toEqual(['film', 'series', 'show'])
  })
})

describe('appName', () => {
  it('shows plays from before the rename under Livyafin, and other apps as they are', () => {
    expect(appName('Wholphin Web')).toBe('Livyafin')
    expect(appName('Livyafin')).toBe('Livyafin')
    expect(appName('Wholphin')).toBe('Wholphin')
    expect(appName('')).toBeNull()
  })

  it("a device's plays under its app's every name: the old one for ours, none as ''", () => {
    expect(clientNamesOf('Livyafin')).toEqual(['Livyafin', 'Wholphin Web'])
    expect(clientNamesOf('Wholphin Web')).toEqual(['Livyafin', 'Wholphin Web'])
    expect(clientNamesOf('Wholphin')).toEqual(['Wholphin'])
    expect(clientNamesOf(null)).toEqual([''])
  })
})
