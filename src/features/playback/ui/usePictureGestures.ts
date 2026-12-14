// What the mouse, finger and wheel do on the player's picture: moving shows the controls, a click plays or pauses, a double click or a middle double tap is fullscreen, a side double tap skips, the wheel sets the volume.
import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type WheelEvent } from 'react'
import { getPlaybackEngine, usePlaybackStore } from '../engine'
import { DOUBLE_TAP_MS, NO_TAP, decideTap, isTap, tapSide } from './touchTaps'
import type { ControllerView } from '../../../ui/lib/useControllerView'
import { isMouseClick, useMouseClickGate } from './useMouseClickGate'
import type { ScreenMode } from './useScreenModes'

interface GestureDeps {
  controller: ControllerView
  /** a dialog or the error screen is up: moving the mouse does not raise the controls */
  covered: boolean
  /** a sheet standing on the control strip keeps the strip up after the pointer leaves it */
  stripSheet: boolean
  fullscreen: ScreenMode
  skipBackMs: number
  skipForwardMs: number
  seekImmediate: (delta: number) => void
  showControls: () => void
  showVolume: () => void
}

/** Handlers for the player root, the click catcher over the picture, the controls overlay and its bottom strip. */
export function usePictureGestures(d: GestureDeps) {
  const engine = getPlaybackEngine()
  const { controller, fullscreen } = d

  const lastMove = useRef({ x: -1, y: -1, t: 0 })
  const overlayHovered = useRef(false)
  const onRootPointerMove = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const m = lastMove.current
    if (Math.abs(e.clientX - m.x) + Math.abs(e.clientY - m.y) < 3) return
    m.x = e.clientX
    m.y = e.clientY
    const now = performance.now()
    if (now - m.t < 150 && controller.visible) return
    m.t = now
    engine.reportInteraction()
    // moving on the floating Skip button / Next Up card must not raise the controls, which hide them
    const onPanel = e.target instanceof Element && !!e.target.closest('[data-skip-segment],[data-next-up]')
    // overlayHovered is only meaningful while the strip shows: a key (Escape, Back) can hide the controls with the
    // pointer still on the strip, and the inert strip then never sends the pointer-leave that would clear it
    if (!d.covered && !(controller.visible && overlayHovered.current) && !onPanel) controller.show()
  }

  // Touch (web): a single tap shows / hides the controls once no second tap follows; a double tap on the left or
  // right third skips back / forward and does nothing else; a double tap in the middle third is fullscreen (touchTaps.ts).
  const tap = useRef({ state: NO_TAP, timer: null as ReturnType<typeof setTimeout> | null })
  // the kind of the last press on the picture: Chrome on Android also sends a dblclick for a double tap, which carries
  // no pointer type and must not reach the mouse's double click (fullscreen) as well
  const lastPointer = useRef('mouse')
  // where and when the finger came down: a release after a swipe or a long press is no tap
  const fingerDown = useRef<{ id: number; x: number; y: number; t: number } | null>(null)
  const onPointerDown = (e: ReactPointerEvent) => {
    lastPointer.current = e.pointerType
    if (e.pointerType !== 'mouse') fingerDown.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }
  }
  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    engine.reportInteraction()
    if (e.pointerType === 'mouse') return
    const down = fingerDown.current
    fingerDown.current = null
    if (!down || down.id !== e.pointerId || !isTap(down, { x: e.clientX, y: e.clientY, t: e.timeStamp })) return
    const rect = e.currentTarget.getBoundingClientRect()
    const side = tapSide(e.clientX, rect.left, rect.width)
    const tp = tap.current
    if (tp.timer) clearTimeout(tp.timer)
    tp.timer = null
    const { action, next } = decideTap(tp.state, Date.now(), side)
    tp.state = next
    if (action === 'skip') d.seekImmediate(side < 0 ? -d.skipBackMs : d.skipForwardMs)
    else if (action === 'fullscreen') {
      if (fullscreen.supported) fullscreen.toggle()
    } else {
      tp.timer = setTimeout(() => {
        tp.timer = null
        tp.state = NO_TAP
        if (controller.visible) controller.hide()
        else d.showControls()
      }, DOUBLE_TAP_MS)
    }
  }
  useEffect(
    () => () => {
      if (tap.current.timer) clearTimeout(tap.current.timer)
    },
    [],
  )
  // Web behaviour (the TV app has no mouse double click): a mouse click's play/pause waits CLICK_WAIT_MS so a double
  // click (fullscreen) leaves the play state as it was. Touch is handled on pointer up.
  const clickGate = useMouseClickGate({ isPaused: () => usePlaybackStore.getState().paused, togglePlay: () => engine.togglePlay() })
  const onClick = (e: ReactMouseEvent) => {
    if (!isMouseClick((e.nativeEvent as PointerEvent).pointerType || lastPointer.current)) return
    clickGate.click()
  }
  const onDoubleClick = (e: ReactMouseEvent) => {
    if (!isMouseClick((e.nativeEvent as PointerEvent).pointerType || lastPointer.current)) return
    clickGate.doubleClick()
    if (fullscreen.supported) fullscreen.toggle()
  }
  const onWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaY) < 1) return
    engine.reportInteraction()
    const st = usePlaybackStore.getState()
    const v = Math.min(1, Math.max(0, Math.round((st.muted ? 0 : st.volume) * 20 + (e.deltaY < 0 ? 1 : -1)) / 20))
    engine.setVolume(v)
    engine.setMuted(v === 0)
    d.showVolume()
  }

  const onOverlayPointerEnter = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse') overlayHovered.current = false
  }
  const strip = {
    onPointerEnter: (e: ReactPointerEvent) => {
      if (e.pointerType !== 'mouse') return
      overlayHovered.current = true
      controller.pulse(Infinity)
    },
    onPointerLeave: (e: ReactPointerEvent) => {
      if (e.pointerType !== 'mouse') return
      overlayHovered.current = false
      // a sheet opening over the strip takes the pointer from it: the strip stays while the sheet is open
      if (!d.stripSheet) controller.pulse()
    },
  }

  return { onRootPointerMove, catcher: { onClick, onDoubleClick, onPointerDown, onPointerUp, onWheel }, onOverlayPointerEnter, strip }
}
