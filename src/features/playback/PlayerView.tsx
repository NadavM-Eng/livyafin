import clsx from 'clsx'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '../../app/toast'
import { usePrefs } from '../../stores/preferences'
import { Button, CircularProgress, ErrorMessage, MaterialIcon, TextButton } from '../../ui'
import { getPlaybackEngine, PlayerSurface, SubtitleLayer, usePlaybackStore } from './engine'
import { canRetryWithTranscoding, isUnavailable, playbackErrorDetail, playbackErrorText } from './playbackErrors'
import styles from './PlayerView.module.css'
import { ChaptersPanel } from './ui/ChaptersPanel'
import { Controller } from './ui/Controller'
import { DebugOverlay } from './ui/DebugOverlay'
import { DownloadSubtitlesDialog } from './ui/DownloadSubtitlesDialog'
import { DpadSeekOverlay } from './ui/DpadSeekOverlay'
import type { Shortcut } from './ui/keymap'
import { NextUpPanel } from './ui/NextUpPanel'
import { PauseIndicator } from './ui/PauseIndicator'
import { PlaybackDialogs } from './ui/PlaybackDialogs'
import { PlayerTopBar } from './ui/PlayerTopBar'
import { QueuePanel } from './ui/QueuePanel'
import { ShortcutsDialog } from './ui/ShortcutsDialog'
import { SkipIndicator } from './ui/SkipIndicator'
import { UnavailableNotice } from './ui/UnavailableNotice'
import { useSeekHold } from './useSeekHold'
import { SkipSegmentButton } from './ui/SkipSegmentButton'
import { STRIP_SHEETS, type ContentScale, type PlayerDialog } from './ui/types'
import { useControllerView } from '../../ui/lib/useControllerView'
import { runShortcut } from './ui/playerShortcuts'
import { useDpadSeek } from './ui/useDpadSeek'
import { usePictureGestures } from './ui/usePictureGestures'
import { stepVolume } from './ui/volumeStep'
import { usePlayerKeys, type PlayerKeyContext } from './ui/usePlayerKeys'
import { useFullscreen, usePersistentVolume, usePictureInPicture } from './ui/useScreenModes'
import { plainT } from '../../lib/format'

const SEGMENT_NAME: Record<string, string> = { Intro: 'intro', Outro: 'outro', Recap: 'recap', Preview: 'preview', Commercial: 'commercial' }

/**
 * The playback screen (W/ui/playback/PlaybackPage.kt PlaybackPageContent + overlay/PlaybackOverlay.kt): the video
 * with subtitles, the controls overlay, D-pad seek feedback, pause and buffering indicators, the floating Skip
 * button, the Next Up panel, the dialogs and the error screen. Mouse, touch and keyboard are layered on the TV
 * focus model (spec 05 §B7).
 *
 * The controls overlay is the web layout the owner asked for, not the TV's: a slim strip at the top (Back, title,
 * clock: PlayerTopBar) and a compact strip at the bottom edge (seek line and one row of flat buttons: Controller),
 * each with its own dark gradient (the bottom one fades in from above its strip), and nothing over the picture
 * between them. The TV's scrim over
 * the whole screen (PlaybackOverlay.kt:133-151) is the web-only preference "Dim the video while the controls
 * are shown", off by default. Chapters and queue are panels opened from the strip (ChaptersPanel, QueuePanel)
 * instead of the overlay states CHAPTERS / QUEUE.
 */
export function PlayerView({ onBack }: { onBack: () => void }) {
  const { t: rawT } = useTranslation()
  const t = plainT(rawT)
  const engine = getPlaybackEngine()
  const timeoutMs = usePrefs('controllerTimeout')
  const dpadSeekMode = usePrefs('dpadSeekMode')
  const oneClickPause = usePrefs('oneClickPause')
  const showClock = usePrefs('showClock')
  const skipBackMs = usePrefs('skipBack')
  const skipForwardMs = usePrefs('skipForward')
  const defaultScale = usePrefs('globalContentScale')
  const debugPref = usePrefs('playbackDebugInfo')
  const dimVideo = usePrefs('webPlayerDimVideo')

  const status = usePlaybackStore((s) => s.status)
  const error = usePlaybackStore((s) => s.error)
  const item = usePlaybackStore((s) => s.item)
  const nextUp = usePlaybackStore((s) => s.nextUp)
  const segment = usePlaybackStore((s) => s.segment)
  const autoplayBlocked = usePlaybackStore((s) => s.autoplayBlocked)
  const frameHeld = usePlaybackStore((s) => s.frameHeld)
  const durationMs = usePlaybackStore((s) => s.durationMs)
  const allowDirectPlay = usePlaybackStore((s) => s.allowDirectPlay)
  const allowDirectStream = usePlaybackStore((s) => s.allowDirectStream)
  const showSignal = usePlaybackStore((s) => s.showControlsSignal)
  const autoSkipped = usePlaybackStore((s) => s.autoSkipped)
  const muted = usePlaybackStore((s) => s.muted)
  const volume = usePlaybackStore((s) => s.volume)

  const controller = useControllerView(timeoutMs)
  const [dialog, setDialog] = useState<PlayerDialog | null>(null)
  const [showDebug, setShowDebug] = useState(debugPref)
  const [scale, setScale] = useState<ContentScale>(defaultScale)
  const [focusPlay, setFocusPlay] = useState(0)
  const [volumeHud, setVolumeHud] = useState(0)
  const [showBuffering, setShowBuffering] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLDivElement>(null)
  // Subtitles go at the skip and come back when the new position is on screen (the TV app keeps them). ASS draws on
  // the video's frames, the others on animation frames.
  const subtitleKind = usePlaybackStore((s) => s.subtitle?.kind)
  const { held: seekHeld, press: pressSeek } = useSeekHold(subtitleKind === 'ass' ? 'video' : 'animation')
  const fullscreen = useFullscreen()
  const pip = usePictureInPicture()
  usePersistentVolume()

  const visible = controller.visible
  const trickplayMode = dpadSeekMode === 'SEEKBAR_TRICKPLAY'
  // D-pad seek: immediate seek with the skip indicator, or (trickplay mode) a pending position committed after 750 ms
  const { skip, seekImmediate, dpadSeek, clearSkip } = useDpadSeek(trickplayMode, visible, pressSeek)

  // Video scale is page state (PlaybackPage.kt:176-184), starting from the global preference.
  useEffect(() => {
    engine.setContentScale(scale)
  }, [engine, scale])
  useEffect(() => () => engine.setContentScale('FIT'), [engine])

  // Hidden controls keep no focus.
  useEffect(() => {
    if (!visible && overlay.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
  }, [visible])

  // Initial focus on Play/Pause when the controls appear from the keyboard. Each request is served once: controls
  // that come up later for another reason (the pointer, a panel opened by its shortcut) leave focus where it is.
  const focusPlayDone = useRef(0)
  useLayoutEffect(() => {
    if (!visible || focusPlay === focusPlayDone.current) return
    focusPlayDone.current = focusPlay
    overlay.current?.querySelector<HTMLElement>('[data-focus-default]')?.focus({ preventScroll: true })
  }, [focusPlay, visible])

  // Subtitle delay and subtitle search hide the controls so the subtitles stay visible (PlaybackPage.kt:779-782).
  useEffect(() => {
    if (dialog === 'search') controller.hide()
  }, [dialog, controller])

  // The engine asks for the controls at the end of an item with "Next up: never" (showControls()).
  // Only a new signal shows them: `controller` changes identity on every show/hide, so depending on it would
  // re-show the controls after each hide and Back could never leave the player.
  const controllerRef = useRef(controller)
  useLayoutEffect(() => {
    controllerRef.current = controller
  })
  useEffect(() => {
    if (showSignal > 0) controllerRef.current.show()
  }, [showSignal])
  // A sheet that stands on the control strip (settings, tracks, chapters, queue) keeps the strip up while it is
  // open; closing it restarts the hide timer. (On the TV the dialog window covers the controller, whose timer
  // runs on underneath.)
  const stripSheet = dialog != null && STRIP_SHEETS.has(dialog)
  useEffect(() => {
    if (!stripSheet) return
    controllerRef.current.show(Infinity)
    return () => controllerRef.current.pulse()
  }, [stripSheet])
  // The error screen owns the keys and pointer; the controls stay hidden behind it.
  useEffect(() => {
    if (error) controllerRef.current.hide()
  }, [error])

  // Buffering spinner only after 250 ms (PlaybackPage.kt:194-205). The same small spinner stands over the held last
  // picture while the next queue entry loads (web: the TV covers the surface in black, which read as a page reload).
  const waiting = status === 'buffering' || (status === 'loading' && frameHeld)
  useEffect(() => {
    if (!waiting) {
      setShowBuffering(false)
      return
    }
    const id = setTimeout(() => setShowBuffering(true), 250)
    return () => clearTimeout(id)
  }, [waiting])

  // Web addition: a toast when a segment was skipped automatically.
  const lastSkipToast = useRef<string | null>(null)
  useEffect(() => {
    if (!autoSkipped || lastSkipToast.current === autoSkipped.segmentId) return
    lastSkipToast.current = autoSkipped.segmentId
    const name = SEGMENT_NAME[autoSkipped.type]
    toast(t('web_playback_auto_skipped', { p1: name ? t(name) : '' }))
  }, [autoSkipped, t])

  useEffect(() => {
    if (!volumeHud) return
    const id = setTimeout(() => setVolumeHud(0), 1000)
    return () => clearTimeout(id)
  }, [volumeHud])

  const showControls = useCallback(
    (focus: boolean) => {
      controller.show()
      if (focus) setFocusPlay((n) => n + 1)
    },
    [controller],
  )

  const showSegment = !!segment && !segment.interacted && !nextUp && !visible && skip.total === 0

  // Back: hide the controls first, then Skip button -> Next Up countdown -> Next Up panel -> leave.
  const back = useCallback(() => {
    if (controller.visible) {
      controller.hide()
      return
    }
    if (!engine.handleBack()) onBack()
  }, [controller, engine, onBack])

  const shortcut = useCallback(
    (s: Shortcut) =>
      runShortcut(s, {
        t,
        skipBackMs,
        skipForwardMs,
        seekImmediate,
        openDialog: setDialog,
        fullscreen,
        pip,
        showVolume: () => setVolumeHud(Date.now()),
        toggleDebug: () => {
          setShowDebug((d) => !d)
          if (!controller.visible) showControls(false)
        },
      }),
    [seekImmediate, skipBackMs, skipForwardMs, fullscreen, pip, controller, showControls, t],
  )

  const adjustVolume = useCallback(
    (dir: -1 | 1) => {
      const st = usePlaybackStore.getState()
      const next = stepVolume(st.volume, st.muted, dir)
      engine.setVolume(next.volume)
      engine.setMuted(next.muted)
      setVolumeHud(Date.now())
    },
    [engine],
  )

  const keyCtx = useRef<PlayerKeyContext>(null as unknown as PlayerKeyContext)
  const latestKeyCtx: PlayerKeyContext = {
    controlsVisible: visible,
    dialogOpen: dialog != null,
    errorShown: error != null,
    dpadSeekVisible: trickplayMode && skip.total !== 0,
    oneClickPause,
    skipBackMs,
    skipForwardMs,
    durationMs,
    dpadSeek,
    showControls: () => showControls(true),
    adjustVolume,
    pulseControls: () => controller.pulse(),
    clearDpadSeek: clearSkip,
    back,
    leave: onBack,
    closeDialog: () => setDialog((d) => (d === 'speed' || d === 'scale' || d === 'quality' ? 'settings' : null)),
    shortcut,
  }
  useLayoutEffect(() => {
    keyCtx.current = latestKeyCtx
  })
  usePlayerKeys(keyCtx)

  // DEV-only test hook for the Playwright verification scripts (opens dialogs the test account may not reach)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__playerUi = { setDialog }
    return () => {
      delete w.__playerUi
    }
  }, [])

  const gestures = usePictureGestures({
    controller,
    covered: !!dialog || !!error,
    stripSheet,
    fullscreen,
    skipBackMs,
    skipForwardMs,
    seekImmediate,
    showControls: () => showControls(false),
    showVolume: () => setVolumeHud(Date.now()),
  })

  // ---------------------------------------------------------------------------------------------
  // Render

  // the black cover only while there is no picture yet (the first start, a track change); a move between entries
  // keeps the last picture with the small spinner (frameHeld)
  const loading = status === 'loading' && !error && !frameHeld
  // a chapter or queue entry was chosen: the panel closes and the controls hide (ChapterRowOverlay.kt:117-121)
  const pickedFromPanel = () => {
    setDialog(null)
    controller.hide()
  }

  return (
    <div
      ref={root}
      data-player-root
      className={clsx(styles.root, nextUp && styles.withNextUp, !visible && !dialog && styles.hideCursor)}
      onPointerMove={gestures.onRootPointerMove}
      onPointerDown={() => engine.reportInteraction()}
    >
      <div className={clsx(styles.player, nextUp && styles.shrunk)}>
        <PlayerSurface>
          {/* while the skip indicator or the seek bar shows, text and PGS lines step up as they do for the controls, so they do not sit under it */}
          <SubtitleLayer raised={visible || skip.total !== 0} lifted={skip.total !== 0 && !visible} hidden={seekHeld} />
          <div className={styles.catcher} {...gestures.catcher} aria-hidden />

          {loading && (
            <div className={styles.cover} data-player-cover>
              <CircularProgress />
            </div>
          )}
          {showBuffering && !loading && (
            <div className={styles.buffering}>
              <CircularProgress />
            </div>
          )}

          {!visible && !dialog && skip.total === 0 && <PauseIndicator />}

          {!visible && skip.total !== 0 && !trickplayMode && (
            <>
              <div className={styles.skipIndicator}>
                <SkipIndicator durationMs={skip.total} seq={skip.seq} onFinish={clearSkip} />
              </div>
              {dpadSeekMode === 'SEEKBAR_MINIMAL' && durationMs > 0 && (
                <div className={styles.miniProgress} style={{ width: `${Math.min(100, (skip.position / durationMs) * 100)}%` }} />
              )}
            </>
          )}
          {!visible && skip.total !== 0 && trickplayMode && (
            <DpadSeekOverlay positionMs={skip.position} durationMs={durationMs} />
          )}

          {volumeHud > 0 && (
            <div className={styles.hud} role="status" aria-label={`${t('web_playback_volume')} ${Math.round((muted ? 0 : volume) * 100)}%`}>
              <MaterialIcon name={muted || volume === 0 ? 'volume_off' : 'volume_up'} size={20} />
              {`${Math.round((muted ? 0 : volume) * 100)}%`}
            </div>
          )}

          {/* Controls overlay (PlaybackOverlay.kt) */}
          <div
            ref={overlay}
            className={clsx(styles.overlay, visible && styles.overlayVisible, dimVideo && !showDebug && styles.dim)}
            inert={!visible}
            data-focus-trap={visible && !dialog && !error ? true : undefined}
            onPointerEnter={gestures.onOverlayPointerEnter}
          >
            <div className={styles.top}>
              <PlayerTopBar onBack={onBack} visible={visible} showClock={showClock} showDebug={showDebug} />
            </div>
            {showDebug && visible && (
              <div
                className={styles.debug}
                onFocusCapture={() => controller.pulse(Infinity)}
                onBlurCapture={() => controller.pulse()}
                onPointerEnter={() => controller.pulse(Infinity)}
                onPointerLeave={() => controller.pulse()}
              >
                <DebugOverlay />
              </div>
            )}
            <div className={styles.bottom} {...gestures.strip}>
              {visible && (
                <div className={styles.slideUp}>
                  <Controller
                    dialog={dialog}
                    onDialog={setDialog}
                    onInteract={(hold) => controller.pulse(hold)}
                    skipBackMs={skipBackMs}
                    skipForwardMs={skipForwardMs}
                    fullscreen={fullscreen}
                    pip={pip}
                  />
                </div>
              )}
            </div>
          </div>

          {autoplayBlocked && !error && (
            <div className={styles.center} data-player-prompt>
              <Button onClick={() => engine.play()} autoFocus>
                <MaterialIcon name="play_arrow" />
                {t('web_playback_click_to_play')}
              </Button>
            </div>
          )}
        </PlayerSurface>
      </div>

      {showSegment && segment && (
        <div className={styles.segment}>
          <SkipSegmentButton
            key={`${segment.segment.Id}`}
            type={segment.segment.Type}
            onSkip={() => engine.skipSegment()}
            onDismiss={() => engine.dismissSegment()}
          />
        </div>
      )}

      {nextUp && (
        <NextUpPanel
          onPlay={() => {
            // the controls stay as they are: the next episode plays in the same player (owner request)
            engine.reportInteraction()
            engine.playNextUp()
          }}
        />
      )}

      {error && isUnavailable(error) ? (
        <UnavailableNotice onBack={onBack} />
      ) : error ? (
        <div className={styles.error} data-player-error data-focus-trap>
          <ErrorMessage title={t('error')} message={playbackErrorText(rawT, error)} detail={playbackErrorDetail(playbackErrorText(rawT, error), error)} />
          <div className={styles.errorActions}>
            <TextButton onClick={() => engine.retry(false)} autoFocus>
              {t('retry')}
            </TextButton>
            {canRetryWithTranscoding(error, item != null, allowDirectPlay, allowDirectStream) && (
              <TextButton onClick={() => engine.retry(true)}>{t('play_with_transcoding')}</TextButton>
            )}
            <TextButton onClick={onBack}>{t('web_back')}</TextButton>
          </div>
        </div>
      ) : null}

      {dialog === 'search' ? (
        <DownloadSubtitlesDialog onClose={() => setDialog(null)} />
      ) : dialog === 'help' ? (
        <ShortcutsDialog onClose={() => setDialog(null)} />
      ) : dialog === 'chapters' ? (
        <ChaptersPanel onClose={() => setDialog(null)} onPicked={pickedFromPanel} />
      ) : dialog === 'queue' ? (
        // a queue entry plays in the same player and the controls stay up (the TV hides them: ChapterRowOverlay.kt)
        <QueuePanel onClose={() => setDialog(null)} onPicked={() => setDialog(null)} />
      ) : dialog ? (
        <PlaybackDialogs
          key={dialog}
          dialog={dialog}
          setDialog={setDialog}
          showDebug={showDebug}
          onToggleDebug={() => setShowDebug((d) => !d)}
          scale={scale}
          onScale={setScale}
          pip={pip}
          onSearchSubtitles={() => {
            controller.hide()
            setDialog('search')
          }}
        />
      ) : null}
    </div>
  )
}
