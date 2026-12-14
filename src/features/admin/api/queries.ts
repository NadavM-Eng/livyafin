// Read hooks for the admin Overview: system info, storage, sessions, scheduled tasks, activity log and installed plugins.
import type {
  ActivityLogEntry,
  PluginInfo,
  SessionInfoDto,
  SystemInfo,
  SystemStorageDto,
  TaskInfo,
} from '@jellyfin/sdk/lib/generated-client/models'
import { getPluginApi } from '@jellyfin/sdk/lib/utils/api/plugin-api'
import { getScheduledTaskApi } from '@jellyfin/sdk/lib/utils/api/scheduled-task-api'
import { getSessionApi } from '@jellyfin/sdk/lib/utils/api/session-api'
import { getSystemApi } from '@jellyfin/sdk/lib/utils/api/system-api'
import type { Api } from '@jellyfin/sdk'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useApi } from '../../../api/session'
import { readActivityLog } from './activityLog'
import { adminKey, adminKeys } from './keys'
import { ACTIVE_WITHIN_SECONDS, POLL_MS, useLivePoll } from './liveStore'
import { toNowPlayingRows, type NowPlayingRow } from './nowPlaying'

/** `GET /System/Info`: `HasPendingRestart`, `HasUpdateAvailable`, version, paths. Re-read each minute; a `RestartRequired` message refetches it at once. */
export function useSystemInfo(): UseQueryResult<SystemInfo> {
  const api = useApi()
  const refetchInterval = useLivePoll(POLL_MS.systemInfo)
  return useQuery({
    queryKey: adminKeys.systemInfo(),
    retry: false,
    queryFn: async () => (await getSystemApi(api).getSystemInfo()).data,
    staleTime: 0,
    refetchInterval,
  })
}

/** `GET /System/Info/Storage`: folders with free and used bytes, and the libraries' folders. */
export function useStorage(): UseQueryResult<SystemStorageDto> {
  const api = useApi()
  return useQuery({
    queryKey: adminKeys.storage(),
    queryFn: async () => (await getSystemApi(api).getSystemStorage()).data,
    staleTime: 60_000,
    // the server sends no message when disks fill up: read again every five minutes
    refetchInterval: 5 * 60_000,
  })
}

/** The sessions read that both hooks below share (one key, one request). */
const sessionsQuery = (api: Api, refetchInterval: number) => ({
  queryKey: adminKeys.sessions(),
  retry: false,
  queryFn: async () => (await getSessionApi(api).getSessions({ activeWithinSeconds: ACTIVE_WITHIN_SECONDS })).data,
  staleTime: 0,
  refetchInterval,
})

/** Active sessions, live over the socket, polled every 2 s while it is down. */
export function useSessions(): UseQueryResult<SessionInfoDto[]> {
  return useQuery(sessionsQuery(useApi(), useLivePoll(POLL_MS.sessions)))
}

/** Sessions that are playing something, as view-model rows (user, client, title parts, position, play method, transcode). */
export function useNowPlaying(): UseQueryResult<NowPlayingRow[]> {
  return useQuery({ ...sessionsQuery(useApi(), useLivePoll(POLL_MS.sessions)), select: toNowPlayingRows })
}

/** All scheduled tasks, hidden ones included (filter with `visibleTasks`); live over the socket, polled every 10 s while it is down. */
export function useScheduledTasks(): UseQueryResult<TaskInfo[]> {
  const api = useApi()
  const refetchInterval = useLivePoll(POLL_MS.tasks)
  return useQuery({
    queryKey: adminKeys.tasks(),
    retry: false,
    queryFn: async () => (await getScheduledTaskApi(api).getTasks()).data,
    staleTime: 0,
    refetchInterval,
  })
}

export const visibleTasks = (tasks: readonly TaskInfo[] | undefined): TaskInfo[] =>
  (tasks ?? []).filter((t) => !t.IsHidden)

/** Installed plugins with their status (`Active`, `Restart`, `Malfunctioned`...). */
export function usePlugins(): UseQueryResult<PluginInfo[]> {
  const api = useApi()
  return useQuery({
    queryKey: adminKeys.plugins(),
    queryFn: async () => (await getPluginApi(api).getPlugins()).data,
    staleTime: 30_000,
  })
}

/** How far back the Overview looks for failed sign-ins. */
export const FAILED_SIGNIN_WINDOW_MS = 7 * 86_400_000

const isFailed = (e: ActivityLogEntry) => e.Type === 'AuthenticationFailed'

/** The server's own rows (a failed sign-in carries the empty user id) from `minDate` on, at most 1000: the older 7 days of a cut log. */
async function readSystemFailures(api: Api, minDate: string): Promise<ActivityLogEntry[]> {
  const found: ActivityLogEntry[] = []
  for (let startIndex = 0; startIndex < 1000; ) {
    const page = (await getSystemApi(api).getLogEntries({ startIndex, limit: 200, minDate, hasUserId: false })).data
    const items = page.Items ?? []
    found.push(...items.filter(isFailed))
    startIndex += items.length
    if (items.length === 0 || startIndex >= (page.TotalRecordCount ?? 0)) break
  }
  return found
}

/**
 * Failed sign-ins of the last 7 days, from the panel's one copy of the activity log (which then reads only the rows newer
 * than the newest it holds). A log too long for the copy is read again for the server's own rows only, so the oldest
 * days are not lost (security review). Its key sits under the activity area, so an `ActivityLogEntry` message refetches it.
 */
export function useFailedSignIns(): UseQueryResult<ActivityLogEntry[]> {
  const api = useApi()
  const refetchInterval = useLivePoll(POLL_MS.activity)
  return useQuery({
    queryKey: adminKey('activity', 'failed-signins'),
    retry: false,
    queryFn: async () => {
      const fromMs = Date.now() - FAILED_SIGNIN_WINDOW_MS
      const log = await readActivityLog(api, fromMs)
      return log.partial ? readSystemFailures(api, new Date(fromMs).toISOString()) : log.entries.filter(isFailed)
    },
    staleTime: 0,
    refetchInterval,
  })
}
