import { getUserViewApi } from '@jellyfin/sdk/lib/utils/api/user-view-api'
import type { Api } from '@jellyfin/sdk'
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { qk } from '../queryKeys'
import { useApi, useUserId } from '../session'

/** `GET /UserViews` as a query (`queryKey`: start-up's early request passes the key `qk()` will give). */
export function userViewsQuery(api: Api, userId: string, queryKey: readonly unknown[] = qk('userViews')) {
  return {
    queryKey,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }: { signal?: AbortSignal }) => (await getUserViewApi(api).getUserViews({ userId }, { signal })).data.Items ?? [],
  }
}

/**
 * The signed-in user's libraries (GET /UserViews). Shared by the nav drawer, home rows and settings,
 * so there is exactly one query for it. Upstream: NavDrawerService / HomeDataService both call
 * userViewsApi.getUserViews(userId).
 */
export function useUserViews(): UseQueryResult<BaseItemDto[]> {
  const api = useApi()
  const userId = useUserId()
  return useQuery({ ...userViewsQuery(api, userId), enabled: !!userId })
}
