// The control strip's "Ends at": now plus the time left at the playing speed, refreshed every second (PlaybackController.kt:203-224).
import { useTranslation } from 'react-i18next'
import { formatTimeOfDay, plainT } from '../../../lib/format'
import { useNow } from '../../../lib/useNow'
import { usePlaybackStore } from '../engine'
import styles from './Controller.module.css'
import { useSeekRange } from './useSeekRange'

/** Nothing for a live channel or before the length is known. */
export function EndsAt() {
  const { t: rawT, i18n } = useTranslation()
  const t = plainT(rawT)
  const range = useSeekRange()
  const rate = usePlaybackStore((s) => s.playbackRate)
  const now = useNow(1000)
  if (range.live || range.endMs <= 0) return null
  const remaining = Math.max(0, range.endMs - range.positionMs)
  return (
    <span className={styles.endsAt} data-player-ends-at>
      {t('ends_at', { p1: formatTimeOfDay(new Date(now + remaining / (rate || 1)), i18n.language) })}
    </span>
  )
}
