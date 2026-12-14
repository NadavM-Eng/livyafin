// The Quick Connect sign-in of a screen not signed in yet: a code from Jellyfin, then polling until a signed-in device approves it; shared by the sign-in page's dialog and the reset page's phone box.
import { useEffect, useRef, useState } from 'react'
import { announceQuickConnect } from '../../api/qcPopup/client'
import type { QcAnnounceBody } from '../../api/qcPopup/types'
import { initiateQuickConnect, SessionError, waitForQuickConnect, type SavedServer } from '../../api/session'

export type QuickConnectSignInState =
  | { kind: 'starting' }
  | { kind: 'waiting'; code: string }
  /** Jellyfin forgot the request while its code was shown (polling answered 404). */
  | { kind: 'expired'; code: string }
  | { kind: 'error'; error: unknown }
  | { kind: 'signed_in'; code: string; name: string }

export interface QuickConnectSignInOptions {
  /**
   * Whom the sign-in is for, when the page knows: their open pages show "Someone wants to sign in as you" once a code is
   * on screen (QC_POPUP_ENABLED). Never the code or this device's name (security review 4, Q1 and Q3).
   */
  announceFor?: QcAnnounceBody | null
  /** Signed in: the session is current. */
  onSignedIn?: (name: string) => void
  /** Quick Connect answered 401: switched off on the server since the page asked. */
  onRejected?: () => void
}

/**
 * Keyed on the server's id and address, not its object: the sign-in page refreshes the saved server while a code is
 * shown, and a new object must not throw away a code a phone is approving, nor announce it again. Once signed in, no
 * new code starts (the sign-in itself updates the saved server). `newCode` starts over; `failures` counts errors.
 */
export function useQuickConnectSignIn(server: SavedServer, options: QuickConnectSignInOptions = {}) {
  const [state, setState] = useState<QuickConnectSignInState>({ kind: 'starting' })
  const [run, setRun] = useState(0)
  const [failures, setFailures] = useState(0)
  const latest = useRef({ server, options })
  useEffect(() => {
    latest.current = { server, options }
  })
  const signedIn = useRef(false)

  useEffect(() => {
    if (signedIn.current) return
    const abort = new AbortController()
    const target = latest.current.server
    void (async () => {
      let code: string | null = null
      try {
        const req = await initiateQuickConnect(target)
        if (abort.signal.aborted) return
        code = req.code
        setState({ kind: 'waiting', code })
        // only once a code is on screen; the answer says nothing, so nothing waits for it
        const whom = latest.current.options.announceFor
        if (whom) void announceQuickConnect(whom)
        const session = await waitForQuickConnect(target, req.secret, abort.signal)
        signedIn.current = true
        const name = session.user.name ?? ''
        setState({ kind: 'signed_in', code, name })
        latest.current.options.onSignedIn?.(name)
      } catch (err) {
        if (abort.signal.aborted || (err instanceof SessionError && err.kind === 'cancelled')) return
        const status = err instanceof SessionError ? err.status : null
        // Jellyfin forgets a request after its minutes: polling then answers 404 (upstream polls on and shows the raw error)
        if (status === 404 && code) {
          setState({ kind: 'expired', code })
          return
        }
        if (status === 401) latest.current.options.onRejected?.()
        setFailures((n) => n + 1)
        setState({ kind: 'error', error: err })
      }
    })()
    return () => abort.abort()
  }, [server.id, server.url, run])

  const newCode = () => {
    setState({ kind: 'starting' })
    setRun((n) => n + 1)
  }
  return { state, failures, newCode }
}
