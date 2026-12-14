/**
 * Seerr connection state per Jellyfin user (port of W/services/SeerrServerRepository.kt and
 * W/services/UserSwitchListener.kt, adapted to a browser).
 *
 * Web deviation (owner, 2026-12-11; docs/spec/auth/seerr-no-sign-in-plan.md): nobody signs in to Seerr. Our server
 * acts for the person with the administrator's connection, so the state here is what our server says about them:
 * their Seerr account and permissions, no account yet, or an account that may not request. Upstream's "add a Seerr
 * server" sign-in (URL, API key, Jellyfin or local user) is not ported; the last version that had it is kept in
 * archive/seerr-per-person-sign-in/.
 */
import { create } from 'zustand'
import { errorMessage } from '../../lib/errors'
import { currentUserKey, useSessionStore } from '../../stores/session'
import { isAuthError, seerrViaServer, serverCode } from './client'
import { seerrApi } from './endpoints'
import { requestFlags, type RequestFlags } from './permissions'
import type { PublicSettings, SeerrUser } from './types'

/**
 * - `unavailable`: this deployment has no Request content (or no working Seerr connection)
 * - `checking`: asking our server
 * - `linked`: the person's Seerr account answers (upstream `SeerrConnectionStatus.Success`)
 * - `error`: Seerr could not be reached (upstream `SeerrConnectionStatus.Error`)
 * - `noAccount`: this person has no Seerr account yet; they can ask the owner for access
 * - `notEligible`: this Jellyfin account may not request at all (no password: a shared guest account)
 */
export type SeerrStatus = 'unavailable' | 'checking' | 'linked' | 'error' | 'noAccount' | 'notEligible'

export interface SeerrState {
  status: SeerrStatus
  /** Request content can be offered (the Discover and Request content entries). */
  available: boolean | null
  settings: PublicSettings | null
  user: SeerrUser | null
  error: string | null
  /** `${serverId}:${userId}` of the Jellyfin user this state belongs to. */
  sessionKey: string | null
}

export const useSeerrStore = create<SeerrState>()(() => ({
  status: 'checking',
  available: null,
  settings: null,
  user: null,
  error: null,
  sessionKey: null,
}))

/**
 * Security review (removal of the per-person sign-in): what this browser kept from it goes, once per page load. The
 * link record (localStorage) and above all an API key, an administrator-level secret (sessionStorage).
 */
function forgetPerPersonSignIn() {
  try {
    globalThis.localStorage?.removeItem('wholphin.seerr.links.v1')
    globalThis.sessionStorage?.removeItem('wholphin.seerr.apikeys.v1')
  } catch {
    // storage blocked: nothing was kept either
  }
}

// ---------------------------------------------------------------------------------------------
// Lifecycle

let generation = 0

/** Asks our server who this Jellyfin user is in Seerr (UserSwitchListener); never a sign-in form. */
export async function refreshSeerr(): Promise<void> {
  const gen = ++generation
  const key = currentUserKey()
  // a stale run (fast user switch) must not overwrite the newer one
  const set = (s: Partial<SeerrState>) => {
    if (gen === generation) useSeerrStore.setState(s)
  }
  const none = { user: null, settings: null }
  if (!seerrViaServer() || !key) {
    set({ ...none, status: 'unavailable', available: false, error: null, sessionKey: key })
    return
  }
  set({ status: 'checking', sessionKey: key, error: null })
  try {
    // both asked at once (one round trip, not two); /auth/me's answer decides, so its error is the one handled below
    const settingsAsked = seerrApi.publicSettings()
    settingsAsked.catch(() => undefined)
    const me = await seerrApi.me()
    const settings = await settingsAsked
    set({ status: 'linked', available: true, settings, user: me, error: null })
  } catch (e) {
    const code = serverCode(e)
    if (code === 'no_seerr_account') set({ ...none, status: 'noAccount', available: true, error: null })
    else if (code === 'no_password') set({ ...none, status: 'notEligible', available: true, error: null })
    // no working key on the server: as if this deployment had no Seerr
    else if (code === 'not_configured') set({ ...none, status: 'unavailable', available: false, error: null })
    else set({ ...none, status: 'error', available: true, error: errorMessage(e) })
  }
}

let bound = false

/** Starts following the Jellyfin session (idempotent). Called by the hooks, so whoever renders first wins. */
export function ensureSeerrBinding() {
  if (bound) return
  bound = true
  forgetPerPersonSignIn()
  let lastKey: string | null | undefined
  const onChange = () => {
    const key = currentUserKey()
    if (key === lastKey) return
    lastKey = key
    void refreshSeerr()
  }
  useSessionStore.subscribe(onChange)
  // Hooks call this during render: start the first probe after it, not inside it.
  queueMicrotask(onChange)
}

/**
 * A Seerr call answered 401/403. 403 is also "missing permission", so confirm with GET /auth/me; when that is refused
 * too, ask our server again what the person's standing is (no account any more, not eligible, or Seerr down).
 */
export async function verifySeerrSession(): Promise<void> {
  const st = useSeerrStore.getState()
  if (st.status !== 'linked') return
  const gen = generation
  // Only write if nothing (a refresh or user switch) happened while /auth/me was in flight.
  const current = () => gen === generation && useSeerrStore.getState().sessionKey === st.sessionKey
  try {
    const me = await seerrApi.me()
    if (current()) useSeerrStore.setState({ user: me })
  } catch (e) {
    if (isAuthError(e) && current()) void refreshSeerr()
  }
}

// ---------------------------------------------------------------------------------------------
// Hooks

/** Request content exists here and answers. Gate the Discover and Request content drawer entries on this. */
export function useSeerrConfigured(): boolean {
  ensureSeerrBinding()
  return useSeerrStore((s) => s.available === true)
}

export interface SeerrSessionView extends SeerrState {
  /** Discover content, Seerr rows and search may call Seerr (upstream `SeerrServerRepository.active`). */
  active: boolean
  flags: RequestFlags
}

/** Full Seerr connection state for the current Jellyfin user. */
export function useSeerrSession(): SeerrSessionView {
  ensureSeerrBinding()
  const st = useSeerrStore()
  return {
    ...st,
    active: st.status === 'linked',
    flags: requestFlags(st.user, st.settings),
  }
}
