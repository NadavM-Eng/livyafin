/**
 * Availability / request-status rules of the Seerr screens, kept pure so they can be unit tested.
 * Sources: W/data/model/DiscoverItem.kt (enums), W/ui/cards/DiscoverItemCard.kt (badges),
 * W/ui/detail/discover/ExpandableDiscoverButtons.kt (primary button), DiscoverMovieViewModel.kt
 * (`canUserCancelRequest`) and DiscoverSeriesViewModel.kt (series availability). The season model of the request
 * dialog is Request content's (src/features/common/requests/requestStatus.ts): one seasons dialog everywhere (owner, 2026-12-11).
 */
import { hasPermission } from './permissions'
import type { MediaRequest, SeerrUser, TvDetails } from './types'

/** `SeerrAvailability` (Seerr server/constants/media.ts). Declaration order = enum ordinal. */
export const SeerrAvailability = {
  UNKNOWN: 1,
  PENDING: 2,
  PROCESSING: 3,
  PARTIALLY_AVAILABLE: 4,
  AVAILABLE: 5,
  BLOCKLISTED: 6,
  DELETED: 7,
} as const
export type Availability = keyof typeof SeerrAvailability

/** `SeerrAvailability.from(status) ?: UNKNOWN`. */
export function availabilityFrom(status: number | null | undefined): Availability {
  const hit = (Object.keys(SeerrAvailability) as Availability[]).find((k) => SeerrAvailability[k] === status)
  return hit ?? 'UNKNOWN'
}

/** `RequestStatus`. */
export const RequestStatus = {
  UNKNOWN: 0,
  PENDING: 1,
  APPROVED: 2,
  DECLINED: 3,
  FAILURE: 4,
  COMPLETED: 5,
} as const
export type RequestStatusName = keyof typeof RequestStatus

export function requestStatusFrom(status: number | null | undefined): RequestStatusName {
  const hit = (Object.keys(RequestStatus) as RequestStatusName[]).find((k) => RequestStatus[k] === status)
  return hit ?? 'UNKNOWN'
}

export type PrimaryButtonKind = 'request' | 'pending' | 'goTo' | 'deleted' | 'blocklisted'

export interface PrimaryButtonState {
  kind: PrimaryButtonKind
  enabled: boolean
  /** PARTIALLY_AVAILABLE adds an always-enabled second "Request" button. */
  showPartialRequest: boolean
}

/**
 * `ExpandableDiscoverButtons` first button. Deleted (gone from the library, by Seerr's own sync or the Jellyfin check
 * in libraryCheck.ts) offers Request, as Seerr's own web page does, unless a request for it is already open:
 * upstream shows a disabled "Deleted" button, which leaves no way to ask for the title again.
 */
export function hasOpenRequest(requests: readonly MediaRequest[] | null | undefined): boolean {
  return (requests ?? []).some((r) => r.status === RequestStatus.PENDING || r.status === RequestStatus.APPROVED)
}

export function primaryButton(a: Availability, canRequest: boolean, openRequest = false): PrimaryButtonState {
  switch (a) {
    case 'UNKNOWN':
      return {
        kind: 'request',
        enabled: canRequest,
        showPartialRequest: false,
      }
    case 'PENDING':
    case 'PROCESSING':
      return { kind: 'pending', enabled: true, showPartialRequest: false }
    case 'PARTIALLY_AVAILABLE':
      return { kind: 'goTo', enabled: true, showPartialRequest: true }
    case 'AVAILABLE':
      return { kind: 'goTo', enabled: true, showPartialRequest: false }
    case 'DELETED':
      return openRequest
        ? { kind: 'pending', enabled: true, showPartialRequest: false }
        : { kind: 'request', enabled: canRequest, showPartialRequest: false }
    case 'BLOCKLISTED':
      return { kind: 'blocklisted', enabled: false, showPartialRequest: false }
  }
}

/**
 * `canUserCancelRequest`: MANAGE_REQUESTS and any request exists, or REQUEST and the user owns a request
 * that is not yet approved.
 */
export function canUserCancelRequest(user: SeerrUser | null | undefined, requests: MediaRequest[] | null | undefined): boolean {
  const list = requests ?? []
  if (hasPermission(user, 'MANAGE_REQUESTS') && list.length > 0) return true
  return (
    hasPermission(user, 'REQUEST') &&
    user?.id != null &&
    list.some((r) => r.requestedBy?.id === user.id && RequestStatus[requestStatusFrom(r.status)] < RequestStatus.APPROVED)
  )
}

/**
 * Which request "Cancel" deletes. Upstream deletes `requests.first()` whoever made it (TODO in
 * DiscoverMovieViewModel.kt / DiscoverSeriesViewModel.kt), which fails with 403 for a normal user when
 * someone else requested first. Fixed: the user's own unapproved request first, else (managers only)
 * the first request.
 */
export function requestToCancel(
  user: SeerrUser | null | undefined,
  requests: MediaRequest[] | null | undefined,
): MediaRequest | null {
  const list = requests ?? []
  const own = list.find(
    (r) =>
      user?.id != null && r.requestedBy?.id === user.id && RequestStatus[requestStatusFrom(r.status)] < RequestStatus.APPROVED,
  )
  if (own) return own
  return hasPermission(user, 'MANAGE_REQUESTS') ? (list[0] ?? null) : null
}

/** `DiscoverSeriesViewModel.updateAvailability`: an UNKNOWN series is PENDING/PROCESSING from the user's requests. */
export function seriesAvailability(tv: TvDetails | null | undefined, userId: number | null | undefined): Availability {
  const overall = availabilityFrom(tv?.mediaInfo?.status)
  if (overall !== 'UNKNOWN') return overall
  const mine = (tv?.mediaInfo?.requests ?? []).filter((r) => r.requestedBy?.id === userId)
  if (mine.some((r) => requestStatusFrom(r.status) === 'PENDING')) return 'PENDING'
  if (mine.some((r) => requestStatusFrom(r.status) === 'APPROVED')) return 'PROCESSING'
  return 'UNKNOWN'
}

/** Request `serverId` rule: null without advanced choices, else the (4K) server id. */
export function requestServerId(
  profileId: number | null | undefined,
  rootFolder: string | null | undefined,
  is4k: boolean,
  serverId: number,
  server4kId: number,
): number | null {
  if (profileId == null && rootFolder == null) return null
  return is4k ? server4kId : serverId
}
