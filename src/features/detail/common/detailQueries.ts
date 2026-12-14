import { itemQuery } from '../../../api/itemQuery'
import type { LibraryApiGetItemsRequest } from '@jellyfin/sdk/lib/generated-client/api/library-api'
// Data of the detail pages (MovieViewModel / EpisodeViewModel / PersonViewModel …): every read is a
// TanStack query keyed under qk('detail', …), so Back shows cached data at once and the shared item
// mutations (useItemActions) patch it in place.
import type { BaseItemDto, BaseItemPerson } from '@jellyfin/sdk/lib/generated-client/models'
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api'
import { getItemsByIds } from '../../../api/library/getItemsByIds'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { usePagedItems, type PagedItems } from '../../../api/library/usePagedItems'
import { itemKey, qk } from '../../../api/queryKeys'
import { useApi, useUserId } from '../../../api/session'
import { itemQueryMeta, type ItemDep } from '../../../api/itemCache'
import { ITEM_ROW_FIELDS } from '../../../api/itemFields'

export const detailKeys = {
  item: (id: string) => itemKey(id),
  localTrailers: (id: string) => qk('detail', 'localTrailers', id),
  similar: (id: string) => qk('detail', 'similar', id),
  people: (id: string) => qk('detail', 'peopleFavorites', id),
}

/** `GET /Items/{id}` with the detail fields (`DetailItemFields`), refetched whenever the page mounts (upstream re-inits on resume). */
export function useDetailItem(itemId: string | undefined) {
  const api = useApi()
  const userId = useUserId()
  return useQuery({ ...itemQuery(api, userId, itemId ?? ''), enabled: !!itemId, refetchOnMount: 'always', meta: itemQueryMeta('played', 'favorite') })
}

/** `TrailerService.getLocalTrailers`: only when LocalTrailerCount > 0. */
export function useLocalTrailers(item: BaseItemDto | undefined) {
  const api = useApi()
  const userId = useUserId()
  const id = item?.Id ?? ''
  return useQuery({
    queryKey: detailKeys.localTrailers(id),
    enabled: !!id && (item?.LocalTrailerCount ?? 0) > 0,
    queryFn: async ({ signal }) => (await getLibraryApi(api).getLocalTrailers({ itemId: id, userId }, { signal })).data,
  })
}

/** `GET /Items/{id}/Similar` (limit 25, ItemRowFields). */
export function useSimilarItems(itemId: string | undefined, enabled = true) {
  const api = useApi()
  const userId = useUserId()
  return useQuery({
    queryKey: detailKeys.similar(itemId ?? ''),
    enabled: !!itemId && enabled,
    meta: itemQueryMeta('deleted'),
    queryFn: async ({ signal }) =>
      (await getLibraryApi(api).getSimilarItems({ itemId: itemId ?? '', userId, fields: ITEM_ROW_FIELDS, limit: 25 }, { signal })).data.Items ?? [],
  })
}

/**
 * `PeopleFavorites.getPeopleFor`: the favorite flag of each person of the item (ids in chunks of 50). Used only for the
 * person menu label, as upstream; the web asks only once a menu is opened (`enabled`), not on every page open.
 */
export function usePeopleFavorites(itemId: string, people: readonly BaseItemPerson[], enabled: boolean) {
  const api = useApi()
  const userId = useUserId()
  const ids = useMemo(() => people.map((p) => p.Id).filter((x): x is string => !!x), [people])
  return useQuery({
    queryKey: [...detailKeys.people(itemId), ids.join(',')],
    enabled: enabled && ids.length > 0,
    meta: itemQueryMeta('favorite'),
    queryFn: async ({ signal }) => {
      const out: Record<string, boolean> = {}
      for (const p of await getItemsByIds(api, ids, { userId }, { chunk: 50, signal })) if (p.Id) out[p.Id] = p.UserData?.IsFavorite ?? false
      return out
    },
  })
}


/** Items request of a paged row / list (`GetItemsRequest` without paging; a filter's params can be spread in). */
export type PagedItemsRequest = Omit<LibraryApiGetItemsRequest, 'startIndex' | 'limit' | 'enableTotalRecordCount'>

/**
 * Upstream `ApiRequestPager` over `GET /Items` (the shared pager): a page is fetched when an index in it is first
 * rendered, and the first page brings the total. A new request keeps the old first page shown until its own arrives.
 */
export function usePagedRequest(key: readonly unknown[], request: PagedItemsRequest | null, pageSize: number, deps: ItemDep[] = []): PagedItems {
  const api = useApi()
  const userId = useUserId()
  return usePagedItems({
    key: [...key, JSON.stringify(request)],
    enabled: request != null,
    pageSize,
    deps,
    keepPrevious: true,
    fetchPage: async (startIndex, limit, withTotal, signal) => {
      const res = await getLibraryApi(api).getItems({ userId, ...request, startIndex, limit, enableTotalRecordCount: withTotal }, { signal })
      return { items: res.data.Items ?? [], total: res.data.TotalRecordCount ?? null }
    },
  })
}
