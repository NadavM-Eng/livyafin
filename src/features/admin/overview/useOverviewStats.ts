// The Overview's chart figures for the current filters: reads the events, the libraries and people, looks up the played items' libraries, builds the numbers once for every chart, and reads the events again when the server reports new activity (at most once a minute).
import { useMemo } from 'react'
import { adminKey } from '../api/keys'
import { useReadAgainOnActivity } from '../api/useReadAgainOnActivity'
import { useItemLibraries, useStatsEvents, useStatsLibraries, useStatsUsers, type StatsEvents } from '../api/statsQueries'
import { buildStats, type Stats } from '../api/statsModel'
import { useOverviewFilters, type OverviewFilters } from './useOverviewFilters'
import { useToday } from '../../../lib/useToday'
import type { LibraryRef } from '../api/statsTypes'

export interface OverviewStats {
  filters: OverviewFilters
  setFilters: (next: Partial<OverviewFilters>) => void
  /** Null while the first answer is on its way. */
  stats: Stats | null
  events: StatsEvents | undefined
  isPending: boolean
  isError: boolean
  /** A new answer is on its way (the old figures stay up meanwhile). */
  isFetching: boolean
  retry: () => void
  libraries: LibraryRef[]
  users: LibraryRef[]
  librariesFailed: boolean
}

export function useOverviewStats(): OverviewStats {
  const [filters, setFilters] = useOverviewFilters()
  const events = useStatsEvents(filters.days, filters.end)
  const libs = useStatsLibraries()
  const users = useStatsUsers()
  const items = useItemLibraries(events.data?.plays, libs.data, true)
  // the charts change with the day, not with the clock: the page renders again once a day, not on every tick
  const today = useToday().getTime()

  const stats = useMemo(() => {
    const e = events.data
    if (!e) return null
    return buildStats({
      source: e.source,
      plays: e.plays,
      signIns: e.signIns,
      days: filters.days,
      // a custom range ends on its last day
      nowMs: filters.end ?? today,
      userId: null,
      people: filters.people,
      libraryId: filters.libraryId,
      libraryOf: items.libraryOf,
      libraries: libs.data ?? [],
      coveredFromMs: e.coveredFromMs,
    })
  }, [events.data, filters.days, filters.end, filters.people, filters.libraryId, items.libraryOf, libs.data, today])

  useReadAgainOnActivity(adminKey('stats', 'events'), events.dataUpdatedAt)

  return {
    filters,
    setFilters,
    stats,
    events: events.data,
    isPending: events.isPending,
    isError: events.isError && !events.data,
    isFetching: events.isFetching || items.isFetching,
    retry: () => void events.refetch(),
    libraries: libs.data ?? [],
    users: users.data ?? [],
    librariesFailed: libs.isError || items.isError,
  }
}
