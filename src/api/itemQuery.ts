// `GET /Items/{id}` as one TanStack query definition under the shared item key; each caller adds its own enabled, staleTime and meta.
import type { Api } from '@jellyfin/sdk'
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api'
import { queryOptions } from '@tanstack/react-query'
import { itemKey } from './queryKeys'

/**
 * `GET /Items/{id}` under the one shared item key. The endpoint has no fields parameter: it always returns the full
 * DTO (DetailItemFields upstream).
 */
export function itemQuery(api: Api, userId: string | undefined, id: string) {
  return queryOptions({
    queryKey: itemKey(id),
    queryFn: async ({ signal }) => (await getLibraryApi(api).getItem({ itemId: id, userId }, { signal })).data,
  })
}
