// The admin panel's reads for Seerr access: the connection, and the people waiting to be allowed to request content, read again on every change its live channel reports and every minute while that channel is down.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { seerrAccessApi, seerrServerMode, type SeerrAccessAdminApi } from '../../../api/seerrAccess'
import { adminKey } from '../api/keys'
import { createLiveChannel } from '../signups/signupLive'
import { errorCode } from './accessModel'

/**
 * The admin side of Seerr access, or null where this deployment has none: our server's Seerr mode (/config.json
 * `seerrServer`, SEERR_SERVER_MODE), or the development mock. Without it nothing is asked, so a server without the
 * routes sees no 404s.
 */
export function accessAdminApi(): SeerrAccessAdminApi | null {
  return seerrServerMode() ? seerrAccessApi.admin : null
}

/** The poll while the live channel is down (as the sign-up list). */
const POLL_MS = 60_000

export const accessKeys = {
  all: () => adminKey('seerrAccess'),
  connection: () => adminKey('seerrAccess', 'connection'),
  list: () => adminKey('seerrAccess', 'list'),
  decided: () => adminKey('seerrAccess', 'decided'),
  person: (jellyfinUserId: string) => adminKey('seerrAccess', 'person', jellyfinUserId),
  noPassword: () => adminKey('seerrAccess', 'noPassword'),
}

/** `read()`, or null when the server has no Seerr access routes (404): the feature is off there, not broken. */
async function orAbsent<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read()
  } catch (e) {
    if (errorCode(e) === 'not_found') return null
    throw e
  }
}

/** The Seerr connection, or null where the server has no Seerr access at all. */
export function useSeerrConnection() {
  const api = accessAdminApi()
  return useQuery({
    queryKey: accessKeys.connection(),
    queryFn: () => orAbsent(() => api!.getConnection()),
    enabled: api != null,
    // the state can change outside this panel (the key in Seerr, Seerr down): read again whenever a page shows it
    staleTime: 0,
  })
}

const live = createLiveChannel()

/** A list kept current by the live channel: read every minute only while that channel is down. */
function useLivePolling(): { refetchInterval: number | false; refetchIntervalInBackground: boolean; staleTime: number } {
  const up = live.useUp()
  return { refetchInterval: up ? false : POLL_MS, refetchIntervalInBackground: false, staleTime: 10_000 }
}

/** The people waiting for a decision (decided asks leave the list; the server keeps them 30 days). Null where the feature is off. */
export function useAccessRows() {
  const api = accessAdminApi()
  return useQuery({ queryKey: accessKeys.list(), queryFn: () => orAbsent(() => api!.list(['waiting'])), enabled: api != null, ...useLivePolling() })
}

/** What a change on the live channel reads again: the waiting list (the badge comes from it) and the decided one. */
function refetchAccess(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: accessKeys.list() })
  void qc.invalidateQueries({ queryKey: accessKeys.decided() })
  void qc.invalidateQueries({ queryKey: accessKeys.noPassword() })
}

/**
 * Everyone who got Seerr access through us, or was declined (security review: who gave it is visible), newest
 * decision first; the server drops them after 30 days. Null where the feature is off.
 */
export function useDecidedAccess() {
  const api = accessAdminApi()
  return useQuery({ queryKey: accessKeys.decided(), queryFn: () => orAbsent(() => api!.list(['approved', 'declined'])), enabled: api != null, ...useLivePolling() })
}

/** Keeps the access list's live channel open while the calling component shows it. */
export function useAccessLive(): void {
  const api = accessAdminApi()
  live.useLive(api != null, api?.events, refetchAccess)
}

/** After a decision or a key change: read the list and the connection again. */
export function useRefreshAccess(): () => Promise<void> {
  const qc = useQueryClient()
  return useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: accessKeys.list() }),
      qc.invalidateQueries({ queryKey: accessKeys.decided() }),
      qc.invalidateQueries({ queryKey: accessKeys.connection() }),
    ])
  }, [qc])
}

/**
 * The person page's "Can request content": what this person can do in Seerr now, read fresh each time the page shows
 * it. Null where the feature is off; an error carries the connection's state (`unreachable`, `not_configured`…).
 */
export function usePersonAccess(jellyfinUserId: string) {
  const api = accessAdminApi()
  return useQuery({
    queryKey: accessKeys.person(jellyfinUserId),
    queryFn: () => orAbsent(() => api!.person(jellyfinUserId)),
    enabled: api != null && jellyfinUserId !== '',
    staleTime: 0,
    retry: false,
  })
}

/** Accounts left without a password (Jellyfin 12 cannot say which), newest first; null where the feature is off. */
export function useNoPasswordList() {
  const api = accessAdminApi()
  return useQuery({ queryKey: accessKeys.noPassword(), queryFn: () => orAbsent(() => api!.noPasswordList()), enabled: api != null, ...useLivePolling() })
}
