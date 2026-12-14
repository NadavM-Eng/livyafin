// What Seerr's film and show pages both ask: the person's Seerr standing, the picture context, the rating, "More like this" and "Recommended", the request options step and Request content's request flow; and the page's backdrop once its title is known.
import { useEffect } from 'react'
import { useDiscoverRating, useRelated, useSeerrImageContext, useSeerrSession, type DiscoverItem } from '../../api/seerr'
import { useRequestFlow } from '../common/requests/useRequestFlow'
import { submitDiscoverBackdrop } from './backdropStore'
import { useRequestOptions } from './useRequestOptions'

export function useDiscoverDetails(kind: 'movie' | 'tv', id: number) {
  const seerr = useSeerrSession()
  const ctx = useSeerrImageContext()
  const rating = useDiscoverRating(kind, id).data
  const similar = useRelated(kind, 'similar', id)
  const recommended = useRelated(kind, 'recommendations', id)
  const options = useRequestOptions(kind)
  // Request content's flow: the request, its Undo notice, Seerr's refusal reason, cancel (owner, 2026-12-11)
  const flow = useRequestFlow()
  return { seerr, ctx, rating, similar, recommended, options, flow }
}

/** The page's backdrop (`backdropService.submit("discover_<kind>_<id>", url)`), once its title is known. */
export function useDiscoverBackdrop(kind: 'movie' | 'tv', item: DiscoverItem | null) {
  useEffect(() => {
    if (item) submitDiscoverBackdrop(`discover_${kind}_${item.id}`, item.backdropUrl)
  }, [kind, item])
}
