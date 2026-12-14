// Cache-invalidation rule for a sorted list of items.
import type { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models'

/**
 * Invalidation tags for a sorted list of items: always 'deleted' (membership); 'played' only when the sort
 * itself depends on it. Watched / favorite marks are patched into the cached items in place (useItemActions),
 * so refetching every loaded page on each toggle (and reshuffling a Random sort) is not needed.
 */
export function sortedListDeps(sort: ItemSortBy): ('played' | 'deleted')[] {
  return sort === 'DatePlayed' || sort === 'SeriesDatePlayed' || sort === 'PlayCount' ? ['played', 'deleted'] : ['deleted']
}
