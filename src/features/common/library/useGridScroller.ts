// The scroll container of a library grid (its width via useGridWidth): whether it is scrolled (the header collapses), the re-pivot after the collapse and the photo pages' header rule.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { bringIntoView, observeResize } from '../../../ui'
import { useHeaderOnFirstRow } from '../useHeaderOnFirstRow'
import { useGridWidth } from './useGridWidth'

const HIDE_AFTER_PX = 24

/** The grid's own scroller and what follows from its scrolling; `loaded` is when the scroller exists. */
export function useGridScroller({
  loaded,
  onScrolled,
  pageScroll,
  rootEl,
  bodyRef,
}: {
  loaded: boolean
  onScrolled?: (scrolled: boolean) => void
  pageScroll: boolean
  rootEl: HTMLDivElement | null
  bodyRef: RefObject<HTMLDivElement | null>
}) {
  const { scroller, width } = useGridWidth(loaded)
  const [scrolled, setScrolled] = useState(false)
  const scrolledByFocus = useRef(false)
  const onScrolledRef = useRef(onScrolled)
  useEffect(() => {
    onScrolledRef.current = onScrolled
  })
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const onScroll = () => {
      const s = el.scrollTop > HIDE_AFTER_PX
      setScrolled((cur) => (cur === s ? cur : s))
    }
    // what moved the grid last: a focus change (arrow keys) or the user scrolling it (wheel, touch, scrollbar,
    // Page Down); a keydown that moves focus is followed by its focusin
    const byUser = () => {
      scrolledByFocus.current = false
    }
    const byFocus = () => {
      scrolledByFocus.current = true
    }
    const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('focusin', byFocus)
    for (const t of userEvents) el.addEventListener(t, byUser, { passive: true, capture: true })
    onScroll()
    return () => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('focusin', byFocus)
      for (const t of userEvents) el.removeEventListener(t, byUser, { capture: true })
    }
  }, [loaded, scroller])
  useEffect(() => onScrolledRef.current?.(scrolled), [scrolled])
  // The header going away changes the list's viewport after the focused item was brought into view: once the
  // collapse has run (250 ms), put the keyboard-focused item on the pivot of the viewport it now has. Not after
  // a wheel or touch scroll: focus did not move, and pulling the card back would undo the user's scroll.
  useEffect(() => {
    if (!scrolled) return
    const id = setTimeout(() => {
      if (!scrolledByFocus.current) return
      const a = document.activeElement
      if (a instanceof HTMLElement && scroller.current?.contains(a) && a.matches(':focus-visible')) bringIntoView(a)
    }, 280)
    return () => clearTimeout(id)
  }, [scrolled, scroller])
  useEffect(() => () => onScrolledRef.current?.(false), [])
  // page scroll: the photo pages' header rule (keyboard focus past the first row hides it, any pointer shows it)
  const headerShown = useHeaderOnFirstRow(pageScroll ? rootEl : null)
  const collapsed = loaded && (pageScroll ? !headerShown : scrolled)
  // page scroll: the grid area reaches from under the header to the bottom of the window (letter column, footer)
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!pageScroll || !rootEl || !body) return
    // set only on a change: the custom property restyles everything under the grid
    let top = ''
    const fit = () => {
      const next = `${Math.max(0, Math.round(body.getBoundingClientRect().top + window.scrollY))}px`
      if (next !== top) rootEl.style.setProperty('--grid-top', (top = next))
    }
    fit()
    const stop = observeResize(rootEl, fit)
    window.addEventListener('resize', fit)
    return () => {
      stop()
      window.removeEventListener('resize', fit)
    }
  }, [pageScroll, rootEl, bodyRef])
  return { scroller, width, scrolled, collapsed }
}
