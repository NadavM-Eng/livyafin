// The icon after a Settings row's title (board ST-App-Rows): the gold "Set by the administrator" shield or the blue "only on this device" mark; its tip (the app's TipLayer) shows on hover, on a tap and while the row has keyboard focus.
import type { MouseEvent, PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { MaterialIcon } from '../../ui'
import styles from './PrefMark.module.css'

export type PrefMarkKind = 'admin' | 'device'

/**
 * Owner's answer 8: an icon on each row the administrator set, with "Set by the administrator" in our own tip (never
 * the browser's title). The icon sits inside the row's button, so it is not a second tab stop: its tip shows while the
 * row has keyboard focus (`data-tip-row`), and screen readers read the label as part of the row's name. A press on the
 * icon shows the tip instead of opening the row.
 */
export function PrefMark({ kind, at }: { kind: PrefMarkKind; at?: number }) {
  const { t, i18n } = useTranslation()
  const label = t(kind === 'admin' ? 'web_pref_set_by_admin' : 'web_pref_kept_on_device')
  const when = at && at > 1e12 ? new Intl.DateTimeFormat(i18n.language, { month: 'short', day: 'numeric' }).format(at) : null
  const tip = kind === 'admin' ? (when ? t('web_pref_set_by_admin_on', { p1: when }) : t('web_pref_set_by_admin_tip')) : t('web_pref_device_only_tip')
  const keep = (e: MouseEvent | PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
  }
  return (
    <span className={styles.mark} data-pref-mark={kind} data-tip={tip} data-tip-row data-tip-tap onPointerDown={keep} onClick={keep}>
      <MaterialIcon name={kind === 'admin' ? 'admin_panel_settings' : 'devices'} size={16} label={label} />
    </span>
  )
}
