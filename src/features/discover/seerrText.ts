// Localized text helpers shared by the Discover components: a badge's name, and a Seerr item's card words.
import { yearOfDate, type Availability, type DiscoverItem } from '../../api/seerr'
import type { Translate } from '../../lib/format'
import type { DiscoverItemCardProps } from '../../ui'
import { availabilityStatus, STATUS_MARK } from '../common/requests/requestStatus'
import { STATUS_KEY } from '../common/requests/requestText'

/** Accessible name of an availability badge, in Request content's words ("Waiting for approval", …). */
export function availabilityLabel(a: Availability, t: Translate): string | undefined {
  const s = availabilityStatus(a)
  return s === 'none' ? undefined : t(STATUS_KEY[s])
}

/** The type chip's word for each kind (plural form, count 1). */
const TYPE_LABEL: Record<DiscoverItem['type'], string | null> = { movie: 'movies', tv: 'tv_shows', person: 'people', unknown: null }

/** A Seerr item's card: its title, year, poster, type chip and availability badge, as Discover and the main search show it. */
export function discoverCardProps(item: DiscoverItem, t: Translate): Pick<DiscoverItemCardProps, 'title' | 'subtitle' | 'posterSrc' | 'mediaType' | 'typeLabel' | 'availability' | 'availabilityLabel'> {
  const year = yearOfDate(item.releaseDate)
  const typeKey = TYPE_LABEL[item.type]
  return {
    title: item.title,
    subtitle: year != null ? String(year) : '',
    posterSrc: item.posterUrl,
    mediaType: item.type,
    typeLabel: typeKey ? t(typeKey, { count: 1 }) : null,
    availability: STATUS_MARK[availabilityStatus(item.availability)] ?? null,
    availabilityLabel: availabilityLabel(item.availability, t),
  }
}
