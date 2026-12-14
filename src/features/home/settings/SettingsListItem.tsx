import type { ReactNode } from 'react'
import { ListItem } from '../../../ui'
import styles from './HomeSettings.module.css'

export type SettingsListItemProps = {
  headline: string
  supporting?: ReactNode
  leading?: ReactNode
  disabled?: boolean
  onClick: () => void
  /** Stable key for focus restore when the inner page that this item opened is popped. */
  focusKey?: string
}

/**
 * `HomeSettingsListItem`: a tv ListItem whose headline is a PreferenceTitle (titleSmall). Unlike the settings rows
 * (ui/prefs), it adds a summary line only when there is one, so a one-line row stays 48dp (56dp with an icon).
 */
export function SettingsListItem({ headline, supporting, leading, disabled, onClick, focusKey }: SettingsListItemProps) {
  const item = (
    <ListItem
      headline={<span className={styles.prefTitle}>{headline}</span>}
      supporting={supporting != null ? <span className={styles.prefSummary}>{supporting}</span> : undefined}
      leading={leading}
      disabled={disabled}
      onClick={onClick}
    />
  )
  return focusKey ? <div data-hs-key={focusKey}>{item}</div> : item
}
