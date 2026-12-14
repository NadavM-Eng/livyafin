// Where keyboard focus goes on the sign-in screen: the first circle once the list arrives, the first circle again after a delete, the person's own circle when their password panel closes, and "Create an account" when the "Coming soon" notice closes.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { focusInitialCard } from './setupHelpers'

export interface SignInFocusInput {
  /** The column holding the circles. */
  column: RefObject<HTMLDivElement | null>
  /** The server's list has arrived. */
  loaded: boolean
  /** /setup/login is open (the panel, the PIN pad or Quick Connect). */
  loginOpen: boolean
  panelOpen: boolean
  /** Whose panel is open; null is "Another account". */
  panelPersonId: string | null
  /** "Coming soon" shows in place of "Create an account". */
  soon: boolean
  create: RefObject<HTMLButtonElement | null>
}

/** Returns what puts focus back on the first circle (after a person is signed out or forgotten). */
export function useSignInFocus({ column, loaded, loginOpen, panelOpen, panelPersonId, soon, create }: SignInFocusInput): () => void {
  const lastSelected = useRef<string | null>(null)
  useEffect(() => {
    if (panelOpen) lastSelected.current = panelPersonId ?? '+'
  }, [panelOpen, panelPersonId])

  const didInitialFocus = useRef(false)
  const [focusFirst, setFocusFirst] = useState(0)
  useEffect(() => {
    // Initial focus on the first circle, once, when nothing is open (upstream UserList.kt requests focus only
    // `if (users.isNotEmpty())`): a list without people focuses nothing, the first arrow key then finds "Another account".
    if (!loaded || loginOpen || didInitialFocus.current) return
    didInitialFocus.current = true
    if (column.current?.querySelector('[data-testid="user-card"]')) focusInitialCard(column.current)
  }, [loaded, loginOpen, column])
  useEffect(() => {
    // After a delete the focused circle is gone: back to the first one (upstream re-inits the list).
    if (focusFirst) focusInitialCard(column.current)
  }, [focusFirst, column])
  const wasPanelOpen = useRef(panelOpen)
  useEffect(() => {
    // The panel closed (Back, browser Back, Escape): focus returns to the circle it belonged to.
    if (wasPanelOpen.current && !panelOpen && lastSelected.current) {
      const id = lastSelected.current
      const sel = id === '+' ? '[data-testid="add-user"]' : `[data-user-id="${CSS.escape(id)}"]`
      const active = document.activeElement
      if (!active || active === document.body || !active.isConnected) column.current?.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true })
    }
    wasPanelOpen.current = panelOpen
  }, [panelOpen, column])

  const wasSoon = useRef(false)
  useEffect(() => {
    // The notice closed: focus goes back to the button it replaced.
    if (wasSoon.current && !soon) create.current?.focus({ preventScroll: true })
    wasSoon.current = soon
  }, [soon, create])

  return () => setFocusFirst((n) => n + 1)
}
