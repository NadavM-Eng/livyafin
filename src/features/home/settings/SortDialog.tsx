import type { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models'
import { useRef } from 'react'
import type { Translate } from '../../../lib/format'
import { BOX_SET_SORT_OPTIONS, sortLabelKey, type SortAndDirection } from '../../../lib/library/sort'
import { MenuList } from '../../../ui/web/Menu'
import { WebDialog } from '../../../ui/web/WebDialog'

type Props = {
  open: boolean
  t: Translate
  title: string
  current: SortAndDirection
  onPick: (sort: ItemSortBy) => void
  onClose: () => void
}

/**
 * `ByParentSortDialogContent` (upstream: a BasicDialog at 5dp, 320dp wide, opened at the start edge):
 * `BoxSetSortOptions`, the active one ticked with its direction. Web: the web kit's dialog and rows.
 */
export function SortDialog({ open, t, title, current, onPick, onClose }: Props) {
  const list = useRef<HTMLDivElement>(null)
  return (
    <WebDialog open={open} onClose={onClose} title={title} initialFocus={() => list.current?.querySelector<HTMLElement>('[data-initial-focus]')}>
      <MenuList
        ref={list}
        label={title}
        close={onClose}
        items={BOX_SET_SORT_OPTIONS.map((sort) => {
          const active = sort === current.sort
          return {
            id: sort,
            label: t(sortLabelKey(sort)),
            checked: active,
            initial: active,
            icon: active ? (current.direction === 'Ascending' ? 'chevronUp' : 'chevronDown') : undefined,
            // the caller closes it
            keepOpen: true,
            run: () => onPick(sort),
          }
        })}
      />
    </WebDialog>
  )
}
