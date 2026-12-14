import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { nextSort, sortLabelKey, type DiscoverSort, type DiscoverSortAndDirection } from '../../api/seerr'
import { FaIcon, TextButton } from '../../ui'
import { Menu } from '../../ui/web/Menu'

export type DiscoverSortButtonProps = {
  options: readonly DiscoverSort[]
  current: DiscoverSortAndDirection
  onChange: (s: DiscoverSortAndDirection) => void
}

/** Upstream `DiscoverSortByButton`: "▼ Popularity"; picking the current option flips the direction; long-press (right-click) flips. */
export function DiscoverSortButton({ options, current, onChange }: DiscoverSortButtonProps) {
  const { t } = useTranslation()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [open, setOpen] = useState(false)
  const up = current.direction === 'asc'
  return (
    <>
      <TextButton
        ref={setAnchor}
        onClick={() => setOpen((v) => !v)}
        onContextMenu={(e) => {
          e.preventDefault()
          onChange({
            ...current,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
          })
        }}
        label={t('web_seerr_sort_label', { p1: t(sortLabelKey(current.sort)) })}
      >
        <FaIcon name={up ? 'caret_up' : 'caret_down'} /> {t(sortLabelKey(current.sort))}
      </TextButton>
      {open && anchor && (
        <Menu
          at={anchor}
          label={t('sort')}
          onClose={() => setOpen(false)}
          items={options.map((o) => ({
            id: o,
            label: t(sortLabelKey(o)),
            checked: o === current.sort,
            initial: o === current.sort,
            icon: o === current.sort ? (up ? 'chevronUp' : 'chevronDown') : undefined,
            run: () => onChange(nextSort(current, o)),
          }))}
        />
      )}
    </>
  )
}
