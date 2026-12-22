import { useQuery } from '@tanstack/react-query'
import { getAppConfig, lockedToOwnServer } from '../../api/config'
import { ensurePresetServer } from '../../api/session'
import { useSessionStore, type SavedServer } from '../../stores/session'

/**
 * The server the user list / login screens act on: the preset server (config.json), or the selected one where the
 * site has no preset or allows other servers.
 * In preset mode an unreachable server is retried through the query.
 */
export function useSetupServer(): { server: SavedServer | null; presetPending: boolean; presetError: boolean; retry: () => void } {
  const preset = !!getAppConfig().serverUrl
  const presetId = useSessionStore((s) => s.presetServerId)
  const selectedId = useSessionStore((s) => s.selectedServerId)
  const servers = useSessionStore((s) => s.servers)
  const id = lockedToOwnServer() ? presetId : (selectedId ?? presetId)
  const presetQuery = useQuery({
    queryKey: ['setup', 'preset'],
    queryFn: ensurePresetServer,
    enabled: preset && !id,
    retry: false,
  })
  return {
    server: id ? (servers[id] ?? null) : null,
    presetPending: preset && !id && presetQuery.isFetching,
    presetError: preset && !id && !presetQuery.isFetching,
    retry: () => void presetQuery.refetch(),
  }
}
