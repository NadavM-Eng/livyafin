// The Discover card grid: Seerr titles as cards in columns of at least 140 dp, 16 apart, each opening its own page; shared by the list pages, the person page, the search tab and the requests tab.
import type { ReactNode, Ref } from 'react'
import type { DiscoverItem } from '../../api/seerr'
import { CardGrid, type CardGridHandle } from '../../ui'
import { DiscoverCard } from './DiscoverCard'

export type DiscoverCardGridProps = {
  items: readonly DiscoverItem[]
  hrefOf: (item: DiscoverItem) => string
  restoreKey: string
  /** The grid's key per index; default the title's type and id. */
  itemKey?: (i: number) => string | number
  empty?: ReactNode
  ref?: Ref<CardGridHandle>
}

export function DiscoverCardGrid({ items, hrefOf, restoreKey, itemKey, empty, ref }: DiscoverCardGridProps) {
  return (
    <CardGrid
      ref={ref}
      count={items.length}
      columns={{ kind: 'auto', minCardWidth: 140 }}
      gap={16}
      restoreKey={restoreKey}
      getItemKey={itemKey ?? ((i) => `${items[i].type}-${items[i].id}`)}
      empty={empty}
      renderItem={(i) => <DiscoverCard item={items[i]} href={hrefOf(items[i])} width="fill" index={i} />}
    />
  )
}
