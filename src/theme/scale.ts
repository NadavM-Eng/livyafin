import { useSyncExternalStore } from 'react'

/**
 * Interface scale. CSS is authored in px where 1px = 1 Android dp; PostCSS rewrites px to rem
 * (16px = 1rem) and the root font size carries the scale, so everything grows together.
 * JS that needs real pixels (virtualizers, canvas) must go through dp()/useDp().
 */
const BASE_ROOT_PX = 16

let userScale = 1
/** A page group drawn for one size asks for it here (the admin panel: 1, as its boards at 1440); null = automatic. */
let fixedAutoScale: number | null = null
let current = computeScale()
const listeners = new Set<() => void>()

/** Automatic scale by viewport width: the TV app is a 960dp-wide canvas, a desktop window is not. */
function autoScale(width: number): number {
  if (width >= 3200) return 1.75
  if (width >= 2400) return 1.5
  if (width >= 1600) return 1.25
  return 1
}

function computeScale(): number {
  const width = typeof window === 'undefined' ? 1280 : window.innerWidth
  return (fixedAutoScale ?? autoScale(width)) * userScale
}

function apply() {
  const next = computeScale()
  if (typeof document !== 'undefined') {
    document.documentElement.style.fontSize = `${BASE_ROOT_PX * next}px`
    // Owner request: the navigation rail and drawer keep the admin panel's size (automatic scale 1) on every width;
    // NavDrawer.module.css zooms them by this factor (the person's own multiplier still applies)
    const width = typeof window === 'undefined' ? 1280 : window.innerWidth
    document.documentElement.style.setProperty('--shell-k', String(1 / (fixedAutoScale ?? autoScale(width))))
  }
  if (next !== current) {
    current = next
    listeners.forEach((l) => l())
  }
}

/** Call once at startup. */
export function initScale() {
  apply()
  window.addEventListener('resize', apply)
}

/**
 * Replaces the automatic width-based scale while a page group is open (the user's own multiplier still applies);
 * null hands it back. The admin panel uses 1: it was designed and approved at 1440 CSS px with this size of text, and
 * on a wider screen it uses the room for more content, not bigger type.
 */
export function setAutoScaleOverride(scale: number | null) {
  fixedAutoScale = scale
  apply()
}

/** User preference multiplier (e.g. 0.8 … 1.5). */
export function setUserScale(multiplier: number) {
  userScale = multiplier
  apply()
}

export function getScale(): number {
  return current
}

/** dp -> device-independent CSS pixels at the current scale. */
export function dp(n: number): number {
  return n * current
}

/** dp -> CSS length string that follows the scale without re-rendering (use for inline styles). */
export function dpCss(n: number): string {
  return `${n / BASE_ROOT_PX}rem`
}

/** Calls `cb` whenever the scale changes; returns the unsubscribe. */
export function subscribeScale(cb: () => void): () => void {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

/** Returns a dp->px converter that re-renders the component when the scale changes. */
export function useDp(): (n: number) => number {
  const scale = useSyncExternalStore(subscribeScale, getScale, () => 1)
  return (n: number) => n * scale
}

function subscribeDpr(cb: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const getDpr = () => (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)

/** The device pixel ratio; re-renders the component when the window moves to a screen with another one. */
export function useDpr(): number {
  return useSyncExternalStore(subscribeDpr, getDpr, () => 1)
}
