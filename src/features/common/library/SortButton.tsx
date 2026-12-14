import type { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { FaIcon, TextButton } from '../../../ui'
import { Menu } from '../../../ui/web/Menu'
import { useTranslate } from '../useTranslate'
import { flipDirection, pickSort, sortLabelKey, type SortAndDirection } from '../../../lib/library/sort'
import styles from './GridHeader.module.css'

type Props = {
  options: readonly ItemSortBy[]
  current: SortAndDirection
  onChange: (s: SortAndDirection) => void
}

const up = (s: SortAndDirection) => s.direction === 'Ascending'

/**
 * `SortByButton` (W/ui/components/SortByButton.kt): a text button "caret + sort name" opening the sort
 * list; picking the current sort flips the direction. TV long-press flips it too: on the web that is a
 * right-click / touch long-press on the button.
 */
export function SortButton({ options, current, onChange }: Props) {
  const { t } = useTranslate()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <>
      <TextButton
        className={styles.sort}
        onClick={(e) => {
          const el = e.currentTarget
          setAnchor((a) => (a ? null : el))
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          onChange({ ...current, direction: flipDirection(current.direction) })
        }}
        title={t('web_sort_flip_hint')}
      >
        <FaIcon name={up(current) ? 'caret_up' : 'caret_down'} />
        <span>{t(sortLabelKey(current.sort))}</span>
      </TextButton>
      {anchor && (
        <Menu
          at={anchor}
          label={t('sort')}
          onClose={() => setAnchor(null)}
          items={options.map((s) => ({
            id: s,
            label: t(sortLabelKey(s)),
            checked: s === current.sort,
            initial: s === current.sort,
            // the current sort shows its direction
            icon: s === current.sort ? (up(current) ? 'chevronUp' : 'chevronDown') : undefined,
            run: () => onChange(pickSort(current, s)),
          }))}
        />
      )}
    </>
  )
}
