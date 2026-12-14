// Whether a server has Quick Connect switched on: one cached answer per server, shared by the sign-in page, the reset page and the drawer.
import { useQuery } from '@tanstack/react-query'
import { BUSY_SERVER_TIMEOUT_MS, getQuickConnectEnabled, type SavedServer } from '../session'

/** The answer's cache key: per server, not per person (it is the server's setting). */
export const quickConnectEnabledKey = (serverId: string | null) => ['setup', serverId, 'quickConnectEnabled'] as const

/** `staleMs`: how long this caller takes an answer as fresh (the sign-in pages 30 s, the drawer 5 minutes). */
export function useQuickConnectEnabled(server: SavedServer | null, staleMs: number) {
  return useQuery({
    queryKey: quickConnectEnabledKey(server?.id ?? null),
    // a busy server answers late: wait as long as for the people list
    queryFn: () => getQuickConnectEnabled(server!, BUSY_SERVER_TIMEOUT_MS),
    enabled: !!server,
    staleTime: staleMs,
  })
}
