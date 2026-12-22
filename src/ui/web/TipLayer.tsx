// The app's one tooltip, mounted once for every page (RootLayout) in place of the browser's white title bubble: any element with `data-tip` (optional `data-tip-title`, `data-tip-when="overflow"`, `data-tip-arrow="none"`, `data-tip-row`) shows one after 0.3 s of hover, at once on keyboard focus, on a tap where it is not a link or button (and on help marks), stays while the pointer is over it, and Escape closes it. The full-screen player makes the whole page full screen, so the tip shows there too.
import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lastInput } from '../lib/inputModality'
import styles from './TipLayer.module.css'
import { isCut, placeTip, type TipPlace } from './tipPlacement'

export const TIP_DELAY_MS = 300
/** The pointer may cross the gap between anchor and tooltip without it closing. */
const LEAVE_GRACE_MS = 120
const TIP_ID = 'admin-tip'

interface Shown {
  anchor: HTMLElement
  text: string
  title: string
  arrow: boolean
  /** Shown by a tap: stays until the next tap. */
  pinned: boolean
  /** Shown by keyboard focus: Escape closes it and goes on (a dialog under it closes too). */
  byFocus?: boolean
}

const anchorOf = (t: EventTarget | null): HTMLElement | null => (t instanceof Element ? t.closest<HTMLElement>('[data-tip]') : null)
/**
 * Keyboard focus: the focused element's own tip, or the one marked `data-tip-row` (a mark in a row's title) inside it or
 * in the setting row it belongs to (focus on the row's switch or drop-down).
 */
const focusAnchorOf = (t: EventTarget | null): HTMLElement | null =>
  anchorOf(t) ?? (t instanceof Element ? (t.querySelector<HTMLElement>('[data-tip-row]') ?? t.closest('[data-admin-row]')?.querySelector<HTMLElement>('[data-tip-row]') ?? null) : null)
const activates = (el: HTMLElement) => el.matches('a[href], button, input, select, textarea, [role="button"], [role="link"]') && !el.hasAttribute('data-tip-tap')

function readTip(el: HTMLElement, pinned: boolean): Shown | null {
  const text = el.dataset.tip ?? ''
  if (!text.trim()) return null
  // a button whose menu or list is open says nothing over it (audit F18: "Display" covered its own menu's title)
  if (el.getAttribute('aria-expanded') === 'true') return null
  if (el.dataset.tipWhen === 'overflow' && !isCut(el)) return null
  return { anchor: el, text, title: el.dataset.tipTitle ?? '', arrow: el.dataset.tipArrow !== 'none', pinned }
}

export function TipLayer() {
  const [shown, setShown] = useState<Shown | null>(null)
  const [place, setPlace] = useState<TipPlace | null>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const current = useRef<Shown | null>(null)
  useEffect(() => {
    current.current = shown
  })

  useEffect(() => {
    let showTimer = 0
    let hideTimer = 0
    const clear = () => {
      window.clearTimeout(showTimer)
      window.clearTimeout(hideTimer)
    }
    const show = (s: Shown | null) => {
      clear()
      setShown(s)
    }
    const hide = () => show(null)
    const inTip = (t: EventTarget | null) => t instanceof Node && !!tipRef.current?.contains(t)

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const el = anchorOf(e.target)
      const cur = current.current
      if (inTip(e.target) || (el && el === cur?.anchor)) return void window.clearTimeout(hideTimer)
      if (!el) return
      window.clearTimeout(showTimer)
      // moving from one tooltip's anchor to the next switches at once, as menus do
      if (cur && !cur.pinned) return show(readTip(el, false))
      showTimer = window.setTimeout(() => setShown(readTip(el, false)), TIP_DELAY_MS)
    }
    const onOut = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const el = anchorOf(e.target)
      const to = e.relatedTarget
      if (el && to instanceof Node && el.contains(to)) return
      if (inTip(to) || (anchorOf(to) && anchorOf(to) === current.current?.anchor)) return
      window.clearTimeout(showTimer)
      if (current.current && !current.current.pinned) {
        window.clearTimeout(hideTimer)
        hideTimer = window.setTimeout(() => setShown(null), LEAVE_GRACE_MS)
      }
    }
    const onFocusIn = (e: FocusEvent) => {
      const el = focusAnchorOf(e.target)
      // a person on the keyboard: a page that puts focus on its first button when it opens shows no tip to a mouse
      if (!el || !(e.target instanceof Element) || !e.target.matches(':focus-visible') || lastInput() !== 'keyboard') return
      const tip = readTip(el, false)
      show(tip && { ...tip, byFocus: true })
    }
    const onFocusOut = (e: FocusEvent) => {
      if (current.current && !current.current.pinned && focusAnchorOf(e.target) === current.current.anchor) hide()
    }
    const onDown = (e: PointerEvent) => {
      const cur = current.current
      if (inTip(e.target)) return
      const el = anchorOf(e.target)
      // a decorative anchor (aria-hidden, a drag handle) gives no pinned tip to a finger
      if (e.pointerType === 'touch' && el && !activates(el) && !el.closest('[aria-hidden="true"]')) {
        // a tap on the same anchor closes it again
        return show(cur?.anchor === el ? null : readTip(el, true))
      }
      if (cur) hide()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && current.current) {
        // a pointed-at or tapped tip closes on its own; one that came with keyboard focus goes with the key's own job
        if (!current.current.byFocus) e.stopPropagation()
        hide()
      }
    }
    const onMove = () => current.current && !current.current.pinned && hide()
    document.addEventListener('pointerover', onOver)
    document.addEventListener('pointerout', onOut)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      clear()
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerout', onOut)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [])

  // the anchor names the tooltip while it shows; an anchor that leaves the page takes the tooltip with it
  useEffect(() => {
    if (!shown) return
    const a = shown.anchor
    const before = a.getAttribute('aria-describedby')
    if (!before?.split(' ').includes(TIP_ID)) a.setAttribute('aria-describedby', before ? `${before} ${TIP_ID}` : TIP_ID)
    const gone = window.setInterval(() => !a.isConnected && setShown(null), 500)
    return () => {
      window.clearInterval(gone)
      if (before == null) a.removeAttribute('aria-describedby')
      else a.setAttribute('aria-describedby', before)
    }
  }, [shown])

  useLayoutEffect(() => {
    const tip = tipRef.current
    if (!shown || !tip) return setPlace(null)
    const r = shown.anchor.getBoundingClientRect()
    setPlace(placeTip({ left: r.left, top: r.top, width: r.width, height: r.height }, { width: tip.offsetWidth, height: tip.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }))
  }, [shown])

  if (!shown || typeof document === 'undefined') return null
  return createPortal(
    <div
      ref={tipRef}
      id={TIP_ID}
      role="tooltip"
      className={styles.tip}
      data-side={place?.side}
      data-arrow={shown.arrow || undefined}
      data-admin-tip
      style={place ? { left: place.left, top: place.top, ['--tip-arrow-x' as string]: `${place.arrowX}px` } : { visibility: 'hidden', left: 0, top: 0 }}
    >
      {shown.title && (
        <span className={styles.title} dir="auto">
          {shown.title}
        </span>
      )}
      <span className={styles.text} dir="auto">
        {shown.text}
      </span>
    </div>,
    document.body,
  )
}
