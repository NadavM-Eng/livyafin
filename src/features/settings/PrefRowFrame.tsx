// Wraps one Settings row: the mark after its title (set by the administrator / only on this device), "· only on this device" after its summary, and its menu with "Only on this device" and "Reset to default".
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { resolveKey } from '../../api/settingsCatalog/layers'
import {
  isPortable,
  layersOf,
  PREFERENCE_DEFAULTS,
  readPrefsCache,
  resetPref,
  setDeviceOnly,
  syncEnabled,
  usePrefs,
  usePrefSource,
  usePrefsStore,
  type PreferenceKey,
} from '../../stores/preferences'
import { PREFERENCE_META } from '../../stores/preferencesMeta.gen'
import { ContextMenu, MaterialIcon, Switch, type DialogEntry } from '../../ui'
import type { MenuPoint } from '../../ui/lib/contextMenu'
import { valueWords } from '../common/prefModel'
import { PrefMark } from './PrefMark'
import styles from './PrefRowFrame.module.css'
import { PrefRowContext, type PrefRowExtras } from '../../ui/prefs/PrefRowContext'

export type PrefRowFrameProps = {
  prefKey: PreferenceKey | null
  title: string
  children: ReactNode
}


/** The value a reset leads to: for a setting that follows the person, what the administrator or a default gives, else built-in. */
function resetTarget(key: PreferenceKey, user: string | null): unknown {
  if (!user || !isPortable(key)) return PREFERENCE_DEFAULTS[key]
  const layers = layersOf(readPrefsCache(user))
  const { [key]: _mine, ...mine } = layers.mine
  return resolveKey(key, { ...layers, mine })?.value ?? PREFERENCE_DEFAULTS[key]
}

/**
 * Web only (no TV equivalent: upstream settings are per device). The menu opens from the row's "more" button, a
 * right-click (at the pointer), the Menu key or a touch long-press, like the TV's long-press menus.
 */
export function PrefRowFrame({ prefKey, title, children }: PrefRowFrameProps) {
  const { t } = useTranslation()
  const user = usePrefsStore((s) => s.user)
  const src = usePrefSource(prefKey)
  const value = usePrefs((p) => (prefKey ? p[prefKey] : undefined))
  const [menu, setMenu] = useState<{ point: MenuPoint | null } | null>(null)

  const portable = !!prefKey && isPortable(prefKey) && !!user
  const deviceOnly = portable && src?.source === 'device'
  const byAdmin = src?.source === 'admin' || src?.source === 'default'

  const extras = useMemo<PrefRowExtras | null>(
    () =>
      prefKey
        ? {
            mark: byAdmin ? <PrefMark kind="admin" at={src?.at} /> : deviceOnly ? <PrefMark kind="device" /> : null,
            summarySuffix: deviceOnly ? (
              <span className={styles.suffix}>
                {' · '}
                <MaterialIcon name="devices" size={12} className={styles.suffixIcon} />
                {t('web_pref_device_only_suffix')}
              </span>
            ) : null,
            openMenu: (point) => setMenu({ point }),
          }
        : null,
    [prefKey, byAdmin, deviceOnly, src?.at, t],
  )
  // settings that do not follow the person (SETTINGS_SYNC_ENABLED off): the rows as they were, no marks, no menu
  if (!prefKey || !extras || !syncEnabled()) return <>{children}</>

  const two = (head: string, sub: string | null) => (
    <span className={styles.item}>
      <span>{head}</span>
      {sub && <span className={styles.sub}>{sub}</span>}
    </span>
  )
  const target = menu ? resetTarget(prefKey, user) : undefined
  const isDefault = JSON.stringify(target) === JSON.stringify(value) && !deviceOnly && src?.source !== 'mine'
  const meta = menu ? PREFERENCE_META.find((m) => m.key === prefKey) : undefined
  const targetWords = meta ? valueWords(meta, target, t) : null

  const items: DialogEntry[] = []
  if (portable) {
    items.push({
      key: 'device',
      headline: two(t('web_pref_device_only'), t(deviceOnly ? 'web_pref_device_only_on' : 'web_pref_device_only_off')),
      leading: <MaterialIcon name="devices" size={20} />,
      trailing: <Switch checked={deviceOnly} presentational />,
      onSelect: () => setDeviceOnly(prefKey, !deviceOnly),
    })
  }
  items.push({
    key: 'reset',
    headline: two(t('web_pref_reset_default'), isDefault ? t('web_pref_already_default') : targetWords ? t('web_pref_default_is', { p1: targetWords }) : null),
    leading: <MaterialIcon name="refresh" size={20} />,
    disabled: isDefault,
    onSelect: () => resetPref(prefKey),
  })

  return (
    <PrefRowContext.Provider value={extras}>
      {children}
      <ContextMenu open={!!menu} title={title} items={items} point={menu?.point ?? null} onClose={() => setMenu(null)} />
    </PrefRowContext.Provider>
  )
}
