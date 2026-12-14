import type { MouseEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ListItem, SwitchItem } from '..'
import { contextMenuPoint } from '../lib/contextMenu'
import styles from './Preference.module.css'
import { PrefMoreButton } from './PrefMoreButton'
import { usePrefRowExtras } from './PrefRowContext'

export type ClickPreferenceProps = {
  id: string
  title: ReactNode
  summary?: ReactNode
  onClick?: () => void
  /**
   * Upstream onLongClick: right-click, the Menu key, or a touch long-press. The ListItem times the touch press
   * itself (src/ui/lib/useLongPress.ts: iOS sends no contextmenu) and swallows the click of the release.
   */
  onLongClick?: () => void
  trailing?: ReactNode
  /** An on/off row (SwitchPreference): drawn as a SwitchItem, which brings its own trailing Switch. */
  checked?: boolean
  leading?: ReactNode
  disabled?: boolean
  titleClassName?: string
}

/**
 * `ClickPreference` (ClickPreference.kt): tv ListItem, headline titleSmall, supporting bodySmall. Web: inside a
 * Settings row frame (PrefRowFrame) it adds the title's mark, "· only on this device" after the summary, and the
 * row's menu: right-click, Menu key, long-press and a "more" button at the end (board ST-App-Rows).
 */
export function ClickPreference({
  id,
  title,
  summary,
  onClick,
  onLongClick,
  trailing,
  checked,
  leading,
  disabled,
  titleClassName,
}: ClickPreferenceProps) {
  const { t } = useTranslation()
  const extras = usePrefRowExtras()
  const rowMenu = onLongClick ? null : extras?.openMenu
  const fullSummary = summary || extras?.summarySuffix ? (
    <span className={styles.summary}>
      {summary}
      {extras?.summarySuffix}
    </span>
  ) : undefined
  const item = {
    className: styles.item,
    headline: (
      <span className={titleClassName ?? styles.title}>
        {title}
        {extras?.mark}
      </span>
    ),
    supporting: fullSummary,
    leading,
    disabled,
    onContextMenu:
      onLongClick || rowMenu
        ? (e: MouseEvent<HTMLElement>) => {
            e.preventDefault()
            if (onLongClick) onLongClick()
            else rowMenu?.(contextMenuPoint(e))
          }
        : undefined,
  }
  return (
    <div className={rowMenu ? `${styles.row} ${styles.withMore}` : styles.row} data-pref-id={id}>
      {checked === undefined ? <ListItem {...item} trailing={trailing} onClick={() => onClick?.()} /> : <SwitchItem {...item} checked={checked} onChange={() => onClick?.()} />}
      {rowMenu && <PrefMoreButton label={t('web_pref_more', { p1: typeof title === 'string' ? title : '' })} onOpen={() => rowMenu(null)} />}
    </div>
  )
}
