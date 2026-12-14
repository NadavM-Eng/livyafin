// What the player tells the server when it leaves a stream (position, Failed, closing the live stream), and the position rules behind it.

/** The element's and the item's time, read once by the engine. */
export interface Clock {
  /**
   * Where the stream being loaded will start, while it loads. The element reads 0 until the backend applies the start
   * seek (ExoPlayer.currentPosition returns the pending seek during preparation); without this an early exit reports
   * Stopped at 0 and wipes the resume point.
   */
  pendingStartMs: number | null
  currentTimeS: number
  /** NaN before metadata, Infinity for a live stream */
  durationS: number
  /** the item's runtime from the server, 0 when unknown */
  itemDurationMs: number
}

/** Why a stream is left: the user or the page stops, a queue move, Next Up, the same title restarted, the final error. */
export type LeaveCause = 'stop' | 'move' | 'next-up' | 'restart' | 'failed'

export function playerPositionMs(c: Clock): number {
  if (c.pendingStartMs != null) return c.pendingStartMs
  return Math.max(0, (c.currentTimeS || 0) * 1000)
}

export function endPositionMs(c: Clock): number {
  return Number.isFinite(c.durationS) && c.durationS > 0 ? c.durationS * 1000 : c.itemDurationMs
}

/** The Stopped report for leaving a stream (`ProgressReporter.release` options). */
export function leaveReport({ cause, clock }: { cause: LeaveCause; clock: Clock }): { positionMs: number; failed: boolean; closeLiveStream: boolean } {
  const end = endPositionMs(clock)
  return {
    // Next Up shows only in the credits or at the end, so the entry being left is watched. Upstream reports the
    // credits' start, under the server's 90 % mark, and leaves it unplayed (W/ui/playback/PlaybackViewModel.kt playNextUp).
    positionMs: cause === 'next-up' && end > 0 ? end : playerPositionMs(clock),
    failed: cause === 'failed',
    // a restart of the same title keeps the tuner's live stream for the new request
    closeLiveStream: cause !== 'restart',
  }
}
