// The player's arrow-key and double-tap seeks with their on-screen indicator: an immediate seek with the skip badge, or (trickplay mode) a pending position committed after 750 ms.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getPlaybackEngine, usePlaybackStore } from '../engine'
import { SEEK_COMMIT_DEBOUNCE_MS } from './SeekBar'

/** Accumulated D-pad seek (PlaybackPage.kt skipIndicatorDuration / skipPosition). */
export interface SkipState {
  total: number
  position: number
  /** increments on every step so the indicator animation restarts */
  seq: number
}

/**
 * `trickplayMode`: seeks wait for the last press and show the trickplay overlay, cleared 1.5 s after the last change.
 * `pressSeek` tells the subtitles a seek is under way (useSeekHold). Showing or hiding the controls cancels the
 * indicator (PlaybackPage.kt:217-221).
 */
export function useDpadSeek(trickplayMode: boolean, controlsVisible: boolean, pressSeek: () => void) {
  const engine = getPlaybackEngine()
  const [skip, setSkip] = useState<SkipState>({ total: 0, position: 0, seq: 0 })
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const skipRef = useRef(skip)
  useLayoutEffect(() => {
    skipRef.current = skip
  })

  useEffect(() => {
    setSkip((s) => (s.total === 0 ? s : { ...s, total: 0 }))
  }, [controlsVisible])

  const updateIndicator = useCallback((delta: number, position: number) => {
    setSkip((s) => {
      const reversed = (s.total > 0 && delta < 0) || (s.total < 0 && delta > 0)
      return { total: (reversed ? 0 : s.total) + delta, position, seq: s.seq + 1 }
    })
  }, [])
  const seekImmediate = useCallback(
    (delta: number) => {
      pressSeek()
      engine.seekBy(delta)
      updateIndicator(delta, engine.positionMs())
    },
    [engine, updateIndicator, pressSeek],
  )
  const dpadSeek = useCallback(
    (delta: number) => {
      if (!trickplayMode) {
        seekImmediate(delta)
        return
      }
      const s = skipRef.current
      const from = s.total === 0 ? engine.positionMs() : s.position
      const dur = usePlaybackStore.getState().durationMs
      const position = Math.min(Math.max(0, from + delta), Math.max(0, dur))
      updateIndicator(delta, position)
      pressSeek()
      if (commitTimer.current) clearTimeout(commitTimer.current)
      commitTimer.current = setTimeout(() => engine.seekTo(position), SEEK_COMMIT_DEBOUNCE_MS)
    },
    [engine, trickplayMode, seekImmediate, updateIndicator, pressSeek],
  )
  useEffect(() => {
    if (!trickplayMode || skip.total === 0) return
    const id = setTimeout(() => setSkip((s) => ({ ...s, total: 0 })), 1500)
    return () => clearTimeout(id)
  }, [trickplayMode, skip.seq, skip.total])
  useEffect(
    () => () => {
      if (commitTimer.current) clearTimeout(commitTimer.current)
    },
    [],
  )
  const clearSkip = useCallback(() => setSkip((s) => ({ ...s, total: 0 })), [])

  return { skip, seekImmediate, dpadSeek, clearSkip }
}
