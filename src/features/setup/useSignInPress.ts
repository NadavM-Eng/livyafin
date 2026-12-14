// A press on a person of the sign-in screen: a saved session opens at once, a person the server lists without a password signs in with the empty one, a PIN asks for the PIN, anyone else gets the password panel; one press at a time.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { loginWithPassword, needsLogin, needsPin, SessionError, switchUser, type SavedServer, type SavedUser } from '../../api/session'
import { toast } from '../../app/toast'
import { patchUser } from '../../stores/session'
import { errorDetail, sessionErrorMessage } from './setupHelpers'
import type { SignInPerson } from './signInPeople'
import type { SignInRoute } from './useSignInRoute'

/** `server` is null only before the screen knows it; nothing can be pressed then. */
export function useSignInPress(server: SavedServer | null, route: SignInRoute) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)

  // trySwitchUser (SwitchUserViewModel.kt:131-165, SwitchUserContent.kt:89-105)
  const switchTo = async (user: SavedUser) => {
    if (!server) return
    setBusy(true)
    try {
      await switchUser(server, user)
      route.finish()
    } catch (err) {
      const kind = err instanceof SessionError ? err.kind : null
      if (kind === 'forbidden') {
        toast(t('login_not_authorized'), { long: true })
      } else {
        toast(kind === 'expired' ? t('login_credentials_expired') : (errorDetail(t, err) ?? sessionErrorMessage(t, err)), {
          long: true,
        })
        route.openPanel(user.name ?? '')
      }
    } finally {
      setBusy(false)
    }
  }

  // Web (owner request, O-41): a user the server lists without a password is signed in by the press, with the
  // empty password, instead of being asked (upstream always opens the dialog). Only for the people on this screen:
  // a name typed under "Another account" is asked for its password as before. On Jellyfin 12, which lists everyone
  // with a password, only for a person whose last sign-in here worked with an empty one (security review 14, J5).
  const signInWithoutPassword = async (u: SignInPerson) => {
    if (!server) return
    setBusy(true)
    try {
      const s = await loginWithPassword(server, u.name ?? '', '')
      patchUser(s.server.id, s.user.id, { emptyPassword: true })
      route.finish()
    } catch (err) {
      // a password was set since the list loaded (or since the last sign-in here): the panel asks for it, and the
      // press asks first from now on. Anything else is shown first.
      if (err instanceof SessionError && err.kind === 'invalid-credentials') patchUser(server.id, u.id, { emptyPassword: false })
      else {
        toast(errorDetail(t, err) ?? sessionErrorMessage(t, err), { long: true })
      }
      route.openPanel(u.name ?? '')
    } finally {
      setBusy(false)
    }
  }

  const press = (u: SignInPerson) => {
    if (busy) return
    const saved = u.saved
    if (!saved || needsLogin(saved)) {
      if (u.noPassword && u.name) void signInWithoutPassword(u)
      // a second press on the open person closes the panel again
      else if (route.panelPerson?.id === u.id) route.closeLogin()
      else route.openPanel(u.name ?? '')
    } else if (needsPin(saved)) route.openLogin(saved.name ?? u.name ?? '', false, true)
    else void switchTo(saved)
  }

  return { press, switchTo }
}
