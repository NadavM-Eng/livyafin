// What Play on a series starts: its next-up episode, else its first (shared by the series page and the requests list).
import type { Api } from '@jellyfin/sdk'
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { getShowApi } from '@jellyfin/sdk/lib/utils/api/show-api'

/**
 * `playNextUp` (SeriesViewModel.kt:509-531): the first `GET /Shows/NextUp?seriesId=` result, else the series'
 * first episode (`GET /Shows/{id}/Episodes?limit=1`), else null.
 */
export async function findEpisodeToPlay(api: Api, userId: string | undefined, seriesId: string): Promise<BaseItemDto | null> {
  const next = await getShowApi(api).getNextUp({ userId, seriesId })
  const first = next.data.Items?.[0]
  if (first) return first
  const eps = await getShowApi(api).getEpisodes({ seriesId, userId, limit: 1 })
  return eps.data.Items?.[0] ?? null
}
