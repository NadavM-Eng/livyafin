// What the sign-in screen's address opens (/setup/login: a person's password panel or "Another account", a saved person's PIN pad, or Quick Connect) and the moves between the list and those, each on its own history entry so Back closes it (flow test F02).
import { useLocation, useNavigate } from 'react-router'
import { needsPin } from '../../api/session'
import { nav } from '../../app/nav'
import { backThenReplace } from '../../app/shell/historyMirror'
import { currentSetupRun } from '../../app/shell/useAppStack'
import { safeNext } from './setupHelpers'
import type { SignInPerson } from './signInPeople'

/**
 * Sign-in request carried by the /setup/login route: `password` opens the password panel, `pin` the PIN pad of a saved
 * person, else Quick Connect. Each has its own history entry, so Back closes it in every browser (flow test F02).
 */
export interface LoginRequest {
  username: string
  password: boolean
  pin?: boolean
}

/** History state marking a /setup/login entry pushed from the list (dismiss = go back). */
interface FromListState {
  fromList?: boolean
}

export interface SignInRouteInput {
  login: LoginRequest | null
  /** The address's `next` as it came: checked here (safeNext), so an unchecked path never reaches `finish`. */
  rawNext: string | null
  people: readonly SignInPerson[]
  /** The people the name filter leaves. */
  visible: readonly SignInPerson[]
  /** The server's Quick Connect switch: true, false, or not known yet. */
  quickConnect: boolean | undefined
  quickConnectPending: boolean
  /** Opening anything closes what else is open (a person's menu, the protection dialog, "Coming soon"). */
  beforeOpen: () => void
}

export function useSignInRoute({ login, rawNext, people, visible, quickConnect, quickConnectPending, beforeOpen }: SignInRouteInput) {
  const navigate = useNavigate()
  const location = useLocation()
  /** Where a sign-in goes: a same-app path, else Home (checked where it is used: security, 2026-12-11). */
  const next = safeNext(rawNext)

  // What /setup/login opens: Quick Connect when asked for and the server has it, else the password panel of the
  // named person, or "Another account" (with the name filled in when the name is not on the list).
  const quickConnectOpen = !!login && !login.password && !login.pin && quickConnect === true
  const panelOpen = !!login && !login.pin && (login.password || (!quickConnectOpen && !quickConnectPending))
  const wanted = login?.username.trim().toLocaleLowerCase() ?? ''
  const named = (p: SignInPerson) => (p.name ?? '').toLocaleLowerCase() === wanted
  // the PIN pad of the named saved person (/setup/login?mode=pin), while that person still has a PIN here
  const pinPerson = login?.pin && wanted ? people.find(named) : undefined
  const pinUser = pinPerson?.saved && needsPin(pinPerson.saved) ? pinPerson.saved : null
  const panelPerson = panelOpen && wanted ? (people.find(named) ?? null) : null
  const panelIndex = !panelOpen ? -1 : panelPerson ? visible.indexOf(panelPerson) : visible.length
  /** The open circle (its panel sits under its row), or null; `visible.length` is "Another account". */
  const selected = panelIndex >= 0 ? panelIndex : null

  // Upstream clears the back stack at Home after a sign-in. The sign-in screens of this visit (server list, user
  // list, the login route's own entry) sit on entries of their own: step back onto the first of them, then replace
  // it, so Back from Home returns to none of them (web: the server list stayed behind Home).
  const finish = () => {
    const target = next ?? nav.home()
    backThenReplace(currentSetupRun() - 1, {
      go: (delta) => void navigate(delta),
      replace: () => void navigate(target, { replace: true }),
      onPop: (cb) => {
        window.addEventListener('popstate', cb, { once: true })
        return () => window.removeEventListener('popstate', cb)
      },
      later: (cb, ms) => {
        const id = setTimeout(cb, ms)
        return () => clearTimeout(id)
      },
    })
  }

  const openLogin = (username: string, password: boolean, pin = false) => {
    beforeOpen()
    const state: FromListState = { fromList: true }
    // The panel opens in place: the router must not scroll a new entry to the top first (it jumped up on phones before
    // the panel's own smooth scroll to the password field, owner)
    void navigate(nav.login({ username, password, pin, next }), { replace: !!login, state: login ? location.state : state, preventScrollReset: true })
  }
  const openPanel = (username: string) => openLogin(username, true)
  const closeLogin = () => {
    if ((location.state as FromListState | null)?.fromList) void navigate(-1)
    else void navigate(nav.users(next), { replace: true, preventScrollReset: true })
  }

  return { next, quickConnectOpen, panelOpen, panelPerson, pinUser, selected, finish, openLogin, openPanel, closeLogin }
}

export type SignInRoute = ReturnType<typeof useSignInRoute>
