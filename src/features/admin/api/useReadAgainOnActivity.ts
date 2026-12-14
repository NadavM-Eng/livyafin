// Reads a query again after the server reports new activity, at most once a minute (the charts and the Activity list).
import { hashKey, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAdminLiveStore } from './liveStore'

/** The shortest time between two reads that new activity starts. */
export const ACTIVITY_READ_GAP_MS = 60_000
/** Activity this close before an answer may have been written after the server read it: it counts as new. */
const RACE_MS = 2_000

/** When to read again (ms from `now`), or null: nothing happened since `readAt`. */
export function activityReadDelay(activityAt: number, readAt: number, now: number): number | null {
  if (!activityAt || !readAt || activityAt < readAt - RACE_MS) return null
  return Math.max(0, readAt + ACTIVITY_READ_GAP_MS - now)
}

/** Invalidates `queryKey` once activity arrives after `readAt` (the query's `dataUpdatedAt`), no sooner than a minute after it. */
export function useReadAgainOnActivity(queryKey: QueryKey, readAt: number): void {
  const activityAt = useAdminLiveStore((s) => s.activityAt)
  const qc = useQueryClient()
  const hash = hashKey(queryKey)
  useEffect(() => {
    const delay = activityReadDelay(activityAt, readAt, Date.now())
    if (delay == null) return
    const timer = setTimeout(() => void qc.invalidateQueries({ queryKey: JSON.parse(hash) as QueryKey }, { cancelRefetch: false }), delay)
    return () => clearTimeout(timer)
  }, [activityAt, readAt, qc, hash])
}
