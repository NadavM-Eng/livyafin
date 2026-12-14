// What each player keyboard shortcut does (keymap.ts names them): play and seek, tracks and dialogs, fullscreen, volume, subtitle delay, speed, panels.
import { toast } from '../../../app/toast'
import { ltr } from '../../../lib/bidi'
import { ticksToMs, type Translate } from '../../../lib/format'
import { getPlaybackEngine, PLAYBACK_SPEEDS, usePlaybackStore } from '../engine'
import { stepSpeed, type Shortcut } from './keymap'
import type { PlayerDialog } from './types'
import type { ScreenMode } from './useScreenModes'

/** The player screen's own parts a shortcut can reach. */
export interface ShortcutUi {
  t: Translate
  skipBackMs: number
  skipForwardMs: number
  seekImmediate: (delta: number) => void
  openDialog: (dialog: PlayerDialog) => void
  fullscreen: ScreenMode
  pip: ScreenMode
  showVolume: () => void
  toggleDebug: () => void
}

export function runShortcut(s: Shortcut, ui: ShortcutUi) {
  const engine = getPlaybackEngine()
  const st = usePlaybackStore.getState()
  if (typeof s === 'object') {
    if (st.durationMs > 0) engine.seekTo((st.durationMs * s.percent) / 100)
    return
  }
  switch (s) {
    case 'toggle-play':
      engine.togglePlay()
      break
    case 'seek-back':
      ui.seekImmediate(-ui.skipBackMs)
      break
    case 'seek-forward':
      ui.seekImmediate(ui.skipForwardMs)
      break
    case 'next':
      engine.next()
      break
    case 'previous':
      engine.previous()
      break
    case 'stop':
      engine.stop('user')
      break
    case 'captions':
      ui.openDialog('captions')
      break
    case 'audio':
      ui.openDialog('audio')
      break
    case 'skip-segment':
      if (st.segment && !st.segment.interacted) engine.skipSegment()
      else if (st.segment) engine.seekTo(ticksToMs(st.segment.segment.EndTicks))
      break
    case 'fullscreen':
      if (ui.fullscreen.supported) ui.fullscreen.toggle()
      break
    case 'pip':
      if (ui.pip.supported) ui.pip.toggle()
      break
    case 'mute':
      engine.setMuted(!st.muted)
      ui.showVolume()
      break
    case 'debug':
      ui.toggleDebug()
      break
    case 'speed-down':
    case 'speed-up': {
      const next = stepSpeed(PLAYBACK_SPEEDS, st.playbackRate, s === 'speed-up' ? 1 : -1)
      if (next != null) {
        engine.setPlaybackRate(next)
        toast(`${ui.t('playback_speed')}: ${ltr(`${next}x`)}`)
      }
      break
    }
    case 'help':
      ui.openDialog('help')
      break
    case 'chapters':
      if (st.chapters.length > 0) ui.openDialog('chapters')
      break
    case 'queue':
      if (st.queue.length > 1) ui.openDialog('queue')
      break
  }
}
