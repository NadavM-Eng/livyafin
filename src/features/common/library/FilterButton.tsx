// The library's Filter button (upstream FilterByButton) and its two menus: the filters, then one filter's values beside it.
import clsx from 'clsx'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { dp } from '../../../theme/scale'
import { Button, CircularProgress, FaIcon, MaterialIcon } from '../../../ui'
import { submenuBeside } from '../../../ui/lib/menuPosition'
import { Menu, type MenuItem } from '../../../ui/web/Menu'
import { useTranslate } from '../useTranslate'
import {
  countFilters,
  deleteFilters,
  isValueSelected,
  selectValue,
  type FilterDef,
  type FilterValue,
  type GetItemsFilter,
} from '../../../lib/library/filter'
import styles from './FilterButton.module.css'
import header from './GridHeader.module.css'

type Props = {
  options: readonly FilterDef[]
  current: GetItemsFilter
  onChange: (f: GetItemsFilter) => void
  getValues: (def: FilterDef) => Promise<FilterValue[]>
  /** The menu is open (upstream `onShow`: focus returns to the button after a reload). */
  onShow?: (open: boolean) => void
}

/** The menus' own top padding (Menu.module.css), so a value lines up with the filter that opened it. */
const MENU_PAD = 6

/**
 * Web: the second menu opens beside the first, level with the row that opened it (against the window's end edge where
 * there is no room beside it); upstream drops it 80 x 16dp from the button, over the first menu's labels.
 */
function besideFirst(row: HTMLElement, size: { width: number; height: number }) {
  const first = row.closest('[role="menu"]')?.getBoundingClientRect() ?? row.getBoundingClientRect()
  const rtl = getComputedStyle(document.documentElement).direction === 'rtl'
  return submenuBeside(first, row.getBoundingClientRect().top, size, { width: window.innerWidth, height: window.innerHeight }, rtl, dp(4), dp(MENU_PAD))
}

/**
 * `FilterByButton` (W/ui/components/FilterByButton.kt): an expandable filter button with the active
 * filter count; menu 1 lists the filters (check on active ones, a red "Remove" on top when any is
 * active), menu 2 lists a filter's values. Multi-select values toggle and keep menu 2 open; Played /
 * Favorite set the value and close it.
 */
export function FilterButton({ options, current, onChange, getValues, onShow }: Props) {
  const { t } = useTranslate()
  const button = useRef<HTMLElement>(null)
  const [at, setAt] = useState<HTMLElement | null>(null)
  const [nested, setNested] = useState<{ def: FilterDef; row: HTMLElement } | null>(null)
  // the values belong to the filter they were loaded for: another filter's list never shows, not even for a frame
  const [loaded, setLoaded] = useState<{ def: FilterDef; values: FilterValue[] } | null>(null)
  const def = nested?.def ?? null
  const values = loaded && loaded.def === def ? loaded.values : null
  const count = countFilters(current, options)

  const close = () => {
    setAt(null)
    setNested(null)
    setLoaded(null)
    onShow?.(false)
  }
  const closeNested = () => {
    setNested(null)
    setLoaded(null)
  }

  // Values of the nested filter (spinner while loading).
  useEffect(() => {
    if (!def) return
    let live = true
    void getValues(def).then((v) => live && setLoaded({ def, values: v }))
    return () => {
      live = false
    }
    // getValues is recreated by the caller on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def])

  const remove = (run: () => void): MenuItem => ({ id: 'remove', label: t('remove'), icon: 'trash', danger: true, keepOpen: true, run })
  const filters: MenuItem[] = [
    ...(count > 0
      ? [
          remove(() => {
            onChange(deleteFilters(current, options))
            close()
          }),
        ]
      : []),
    ...options.map(
      (o, i): MenuItem => ({
        id: o.kind,
        label: t(o.labelKey),
        icon: o.get(current) != null ? 'check' : undefined,
        submenu: true,
        // focus starts on the first filter, not on Remove
        initial: i === 0,
        lineBefore: i === 0 && count > 0,
        keepOpen: true,
        run: (row) => setNested({ def: o, row }),
      }),
    ),
  ]

  const chosen = def ? def.get(current) : null
  const valueItems: MenuItem[] = !def
    ? []
    : [
        ...(chosen != null
          ? [
              remove(() => {
                onChange(def.set(current, null))
                closeNested()
              }),
            ]
          : []),
        ...(values ?? []).map((v, i): MenuItem => {
          const label = def.kind === 'CommunityRating' ? `${v.name}+` : v.name === 'True' || v.name === 'False' ? t(v.name === 'True' ? 'web_true' : 'web_false') : v.name
          return {
            id: `${v.name}:${String(v.value)}`,
            label:
              def.kind === 'CommunityRating' ? (
                <span className={styles.star}>
                  <MaterialIcon name="star" className={styles.starIcon} />
                  {label}
                </span>
              ) : (
                label
              ),
            checked: isValueSelected(def, current, v),
            toggle: def.supportMultiple,
            initial: i === 0,
            lineBefore: i === 0 && chosen != null,
            keepOpen: true,
            run: () => {
              onChange(selectValue(def, current, v))
              if (!def.supportMultiple) closeNested()
            },
          }
        }),
      ]

  // the back arrow (left, right in Hebrew) closes the values and returns to their filter
  const backKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const rtl = getComputedStyle(document.documentElement).direction === 'rtl'
    if (e.key !== (rtl ? 'ArrowRight' : 'ArrowLeft')) return
    e.preventDefault()
    e.stopPropagation()
    closeNested()
  }

  return (
    <>
      <Button
        ref={button}
        variant="expandable"
        label={t('filter')}
        title={t('filter')}
        className={clsx(header.expand, styles.button)}
        onClick={() => {
          if (at) return close()
          onShow?.(true)
          setAt(button.current)
        }}
      >
        <span className={header.faBox}>
          <FaIcon name="filter" />
        </span>
        {count > 0 && <span className={styles.count}>{count}</span>}
        <span className={header.reveal} aria-hidden>
          <span className={header.revealInner}>
            <span className={header.label}>{t('filter')}</span>
          </span>
        </span>
      </Button>
      {at && <Menu at={at} items={filters} label={t('filter')} onClose={close} />}
      {at && nested && (
        <Menu at={nested.row} place={(row, size) => besideFirst(row as HTMLElement, size)} items={valueItems} label={t(nested.def.labelKey)} onClose={closeNested} onKeyDown={backKey}>
          {values == null ? (
            <div className={styles.spinner}>
              <CircularProgress size={48} label={t('loading')} />
            </div>
          ) : values.length === 0 ? (
            <p className={styles.empty}>{t('no_results')}</p>
          ) : null}
        </Menu>
      )}
    </>
  )
}
