// The control strip's first line: elapsed time, the seek bar and the remaining time (or the Live badge), the one part of the strip that changes as the film plays.
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { formatClock, plainT } from '../../../lib/format'
import { getPlaybackEngine } from '../engine'
import styles from './Controller.module.css'
import { SeekBar } from './SeekBar'
import { useSeekRange } from './useSeekRange'

/**
 * The times are clocks ("52:53", "-1:07:20") instead of upstream's words. It reads the position itself, so the rest
 * of the strip (about thirty buttons and icons) does not render with every `timeupdate`.
 */
export function ControllerSeekRow({ skipBackMs, skipForwardMs, onInteract }: { skipBackMs: number; skipForwardMs: number; onInteract: (holdMs?: number) => void }) {
  const t = plainT(useTranslation().t)
  const engine = getPlaybackEngine()
  const range = useSeekRange()
  const remaining = Math.max(0, range.endMs - range.positionMs)
  const elapsed = formatClock(range.positionMs - range.startMs)
  // Room for the longest text of this item ("1:52:53" needs more than "52:53"), so the seek bar keeps its length
  // when a time gains or loses a character. Counted in `ch`: the digits have one width and ":" is narrower.
  const timeChars = Math.max(formatClock(range.endMs - range.startMs).length, elapsed.length)

  return (
    <div className={styles.seekRow} style={{ '--time-ch': timeChars } as CSSProperties}>
      <span className={styles.time} dir="ltr" data-player-time="elapsed">
        {elapsed}
      </span>
      <div className={styles.seek}>
        <SeekBar
          positionMs={range.positionMs}
          durationMs={range.endMs}
          startMs={range.startMs}
          bufferedMs={range.bufferedMs}
          skipBackMs={skipBackMs}
          skipForwardMs={skipForwardMs}
          onSeek={(ms) => engine.seekTo(ms)}
          onInteract={onInteract}
          disabled={range.endMs <= range.startMs}
        />
      </div>
      {range.live ? (
        <span className={styles.live}>{t('web_playback_live')}</span>
      ) : (
        <span className={styles.timeEnd} dir="ltr" data-player-time="remaining">{`-${formatClock(remaining)}`}</span>
      )}
    </div>
  )
}
