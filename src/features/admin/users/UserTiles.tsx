// The four tiles of one user's page (board P-User): plays and time watched in the last 30 days, devices, and how many libraries the person can open.
import type { UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNow } from '../../../lib/useNow'
import { useStatsEvents, useStatsLibraries } from '../api/statsQueries'
import { useUserDevices } from '../api/users'
import { StatTile, StatTiles, TileIcon } from '../ui/StatTile'
import { normaliseId } from '../api/ids'
import { shortNumber } from '../ui/shortNumber'

export function UserTiles({ userId, policy }: { userId: string; policy: UserPolicy }) {
  const { t, i18n } = useTranslation()
  const devices = useUserDevices(userId)
  const libraries = useStatsLibraries()
  const events = useStatsEvents(30)
  const now = useNow(30_000)
  const userStats = useMemo(() => {
    const e = events.data
    if (!e) return null
    const from = now - 30 * 86_400_000
    const mine = e.plays.filter((p) => p.at >= from && normaliseId(p.userId) === userId)
    return { plays: mine.length, seconds: e.source === 'plugin' ? mine.reduce((a, p) => a + (p.seconds ?? 0), 0) : null }
  }, [events.data, userId, now])
  const libs = libraries.data ?? []
  const enabledFolders = (policy.EnabledFolders ?? []).map((f) => normaliseId(f) ?? f)
  const folderCount = policy.EnableAllFolders ? libs.length : enabledFolders.filter((f) => libs.some((l) => l.id === f)).length
  const tileValue = (n: number | null | undefined) => (n == null ? '–' : shortNumber(n, i18n.language))
  return (
    <StatTiles label={t('web_admin_user_tiles')}>
      <StatTile name="plays" icon={<TileIcon name="playCircle" />} value={tileValue(userStats?.plays)} caption={t('web_admin_user_tile_plays')} />
      <StatTile
        name="watched"
        icon={<TileIcon name="time" />}
        value={userStats?.seconds == null ? '–' : t('web_admin_user_hours', { p1: shortNumber(Math.round(userStats.seconds / 3600), i18n.language) })}
        caption={userStats && userStats.seconds == null ? t('web_admin_user_tile_watched_core') : t('web_admin_user_tile_watched')}
      />
      <StatTile name="devices" icon={<TileIcon name="devices" />} value={tileValue(devices.data?.length)} caption={t('web_admin_user_tile_devices')} />
      <StatTile
        name="libraries"
        icon={<TileIcon name="library" />}
        value={policy.EnableAllFolders ? t('web_admin_user_all') : libraries.data ? t('web_admin_user_of', { p1: folderCount, p2: libs.length }) : '–'}
        caption={t('web_admin_user_tile_libraries')}
      />
    </StatTiles>
  )
}
