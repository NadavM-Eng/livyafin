// The TV guide's "now" line, a child of the grid that alone re-renders on its 15 s tick.
import { useNow } from '../../lib/useNow'
import { hoursBetween } from './guideModel'
import styles from './NowLine.module.css'

const NOW_TICK_MS = 15_000

type Props = {
  guideStart: number
  /** where the programs start (the channel column's width) */
  start: number
  hourWidth: number
  width: number
  height: number
}

/** The current-time line over the programs, full height; not drawn before the guide's start. */
export function NowLine({ guideStart, start, hourWidth, width, height }: Props) {
  const now = useNow(NOW_TICK_MS)
  const left = start + hoursBetween(guideStart, now) * hourWidth
  if (left < start) return null
  return <div className={styles.now} aria-hidden style={{ left, width, height }} />
}
