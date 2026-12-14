// `GET /Items` for a long list of ids, a fixed number per request, one request after another: the items of every request in order.
import type { Api } from '@jellyfin/sdk'
import type { LibraryApiGetItemsRequest } from '@jellyfin/sdk/lib/generated-client/api/library-api'
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api'

/** The items of `ids`, `chunk` ids per request (a long id list makes a URL too long for the server), with `params` on each. */
export async function getItemsByIds(
  api: Api,
  ids: readonly string[],
  params: Omit<LibraryApiGetItemsRequest, 'ids'>,
  { chunk, signal }: { chunk: number; signal?: AbortSignal },
): Promise<BaseItemDto[]> {
  const out: BaseItemDto[] = []
  for (let i = 0; i < ids.length; i += chunk) {
    const res = await getLibraryApi(api).getItems({ ...params, ids: ids.slice(i, i + chunk) }, { signal })
    out.push(...(res.data.Items ?? []))
  }
  return out
}
