import { useTranslation } from 'react-i18next'
import { pictureAt, type DiscoverItem } from '../../api/seerr'
import { plainT } from '../../lib/format'
import { DISCOVER_CARD_DP, DiscoverItemCard } from '../../ui'
import { hoverIntentProps, useHoverIntent } from '../common/hoverIntent'
import { useLinkClick } from '../common/links'
import { discoverCardProps } from './seerrText'

export type DiscoverCardProps = {
  item: DiscoverItem
  href: string
  /** Hover / keyboard focus (updates the page header and backdrop). */
  onActive?: (item: DiscoverItem) => void
  width?: number | 'fill'
  showOverlay?: boolean
  index?: number
  /** Stable key for focus restore on Back (`data-focus-key`, see app/shell/useFocusRestore). */
  focusKey?: string
}

/** `DiscoverItemCard` for a Seerr item (seerrText's card words), its poster asked at the card's width. */
export function DiscoverCard({ item, href, onActive, width, showOverlay = true, index, focusKey }: DiscoverCardProps) {
  const { t } = useTranslation()
  const link = useLinkClick()
  // Mouse hover takes the header and backdrop only after the shared intent delay; keyboard focus is immediate.
  const hover = useHoverIntent<string>()
  return (
    <div
      dir="auto"
      {...hoverIntentProps(hover, 'card', onActive && (() => onActive(item)))}
      style={width === 'fill' ? { width: '100%' } : undefined}
    >
      <DiscoverItemCard
        href={href}
        onClick={link(href)}
        {...discoverCardProps(item, plainT(t))}
        posterSrc={width === 'fill' ? item.posterUrl : pictureAt(item.posterUrl, width ?? DISCOVER_CARD_DP)}
        showOverlay={showOverlay}
        width={width}
        surfaceProps={{
          ...(index != null ? { 'data-index': index } : {}),
          'data-focus-key': focusKey ?? `discover:${item.type}:${item.id}:${index ?? 0}`,
        }}
      />
    </div>
  )
}
