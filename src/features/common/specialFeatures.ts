// The extras of a movie, series, season or album (`GET /Items/{id}/SpecialFeatures`), one query shared by the detail and music pages.
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api'
import { useQuery } from '@tanstack/react-query'
import { qk } from '../../api/queryKeys'
import { useApi, useUserId } from '../../api/session'
import { itemQueryMeta } from '../../api/itemCache'

/** `GET /Items/{id}/SpecialFeatures`. Failures are silent (upstream). */
export function useSpecialFeatures(itemId: string | null | undefined, enabled = true) {
  const api = useApi()
  const userId = useUserId()
  return useQuery({
    queryKey: qk('detail', 'extras', itemId ?? ''),
    enabled: !!itemId && enabled,
    // Fresh on every visit, as the detail item (upstream reloads extras on ON_RESUME, spec 08 BR-8). staleTime 0
    // as well: the series overview enables this query only once its season is known, after the mount.
    refetchOnMount: 'always',
    staleTime: 0,
    meta: itemQueryMeta('played'),
    queryFn: async ({ signal }) => (await getLibraryApi(api).getSpecialFeatures({ itemId: itemId ?? '', userId }, { signal })).data,
  })
}
