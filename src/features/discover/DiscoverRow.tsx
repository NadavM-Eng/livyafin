import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { DiscoverItem } from '../../api/seerr'
import { ItemRow, ViewMoreCard } from '../../ui'
import { hoverIntentProps, useHoverIntent } from '../common/hoverIntent'
import { useLinkClick } from '../common/links'
import { DiscoverCard } from './DiscoverCard'
import { DiscoverRowState } from './DiscoverRowState'

export type DiscoverRowProps = {
  title: string
  query: Pick<UseQueryResult<DiscoverItem[]>, 'data' | 'error' | 'isPending' | 'isError'>
  hrefOf: (item: DiscoverItem) => string
  onActive?: (item: DiscoverItem, index: number) => void
  /** "View more" card at the end (DiscoverMoreResult). */
  viewMoreHref?: string
  onViewMoreActive?: () => void
  restoreKey?: string
  /**
   * Detail pages: render the row only once it has items (upstream `if (similar.isNotEmpty())`), so nothing
   * shows while it loads, when it is empty, or when the fetch failed.
   */
  hideWhenEmpty?: boolean
}

/** Upstream `DiscoverRow` / `DiscoverItemRow`: loading -> title + "Loading…", error -> ErrorMessage, else the cards. */
export function DiscoverRow({
  title,
  query,
  hrefOf,
  onActive,
  viewMoreHref,
  onViewMoreActive,
  restoreKey,
  hideWhenEmpty,
}: DiscoverRowProps) {
  const { t } = useTranslation()
  const link = useLinkClick()
  // as the cards beside it (DiscoverCard): hover takes the header only after the shared intent delay
  const hover = useHoverIntent<string>()
  if (hideWhenEmpty && (query.isError || query.isPending || !query.data?.length)) return null
  if (query.isError || query.isPending) return <DiscoverRowState title={title} query={query} />
  const items = query.data ?? []
  const count = items.length + (viewMoreHref ? 1 : 0)
  return (
    <ItemRow
      title={title}
      count={count}
      itemWidth={(172 * 2) / 3}
      restoreKey={restoreKey}
      getItemKey={(i) => (i < items.length ? `${items[i].type}-${items[i].id}-${i}` : 'more')}
      renderItem={(i) =>
        i < items.length ? (
          <DiscoverCard
            item={items[i]}
            href={hrefOf(items[i])}
            index={i}
            focusKey={`discover:${restoreKey ?? title}:${i}`}
            onActive={onActive ? (it) => onActive(it, i) : undefined}
          />
        ) : (
          <div {...hoverIntentProps(hover, 'more', onViewMoreActive)}>
            <ViewMoreCard label={t('view_more')} href={viewMoreHref} onClick={viewMoreHref ? link(viewMoreHref) : undefined} />
          </div>
        )
      }
    />
  )
}
