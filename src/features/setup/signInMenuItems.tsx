// The menu of a person on the sign-in screen (right-click, or the "more" button on touch screens): Switch user, Forgot password?, Profile protection, Sign out and Forget on this device, each where it applies.
import type { TFunction } from 'i18next'
import { needsLogin, removeUser, signOut, type SavedServer, type SavedUser } from '../../api/session'
import { FaIcon, MaterialIcon, type DialogEntry } from '../../ui'
import type { SignInPerson } from './signInPeople'
import { LineIcon } from '../../ui/web/LineIcon'

export interface SignInMenuActions {
  /** The same as pressing the person. */
  onSwitch: () => void
  /** Board FP-Entry: the reset page for this name. */
  onForgot: () => void
  onProtect: (saved: SavedUser) => void
  /** The person was signed out or forgotten: focus goes back to the first circle. */
  onGone: () => void
}

export function signInMenuItems(t: TFunction, server: SavedServer, u: SignInPerson, a: SignInMenuActions): DialogEntry[] {
  const items: DialogEntry[] = [
    {
      key: 'switch',
      headline: t('switch_user'),
      leading: <FaIcon name="arrow_left_arrow_right" size={20} />,
      onSelect: a.onSwitch,
    },
  ]
  // Web addition (board FP-Entry): "Forgot password?" for anyone the server lists with a password.
  if (!u.noPassword) {
    items.push({
      key: 'forgot',
      headline: t('web_reset_forgot'),
      leading: <LineIcon name="key" size={20} />,
      onSelect: a.onForgot,
    })
  }
  const saved = u.saved
  // Web addition: the protection choice upstream keeps in Settings, for saved users that can already be
  // opened without a server login (a PIN must be typed before it can be changed; see ProfileProtectionDialog).
  if (saved && !needsLogin(saved)) {
    items.push({
      key: 'protect',
      headline: t('profile_protection'),
      leading: <FaIcon name="user" size={20} />,
      onSelect: () => a.onProtect(saved),
    })
  }
  // Web addition: sign a user with a saved token out (revoke and forget the token) and stay on this list. The
  // drawer's profile entry leaves the current user before showing this list, so any saved token qualifies.
  if (saved?.accessToken) {
    items.push({
      key: 'signout',
      headline: t('web_sign_out'),
      leading: <FaIcon name="circle_xmark" size={20} />,
      onSelect: () => {
        void signOut({ server, user: saved }).then(() => a.onGone())
      },
    })
  }
  if (saved) {
    // Web (flow test F09): upstream's "Delete" only forgets the profile here, and its token stays a live device on
    // the server; the web signs that token out first, and says what it does: the account itself is untouched.
    items.push({
      key: 'delete',
      headline: t('web_forget_on_device'),
      leading: <MaterialIcon name="delete" />,
      leadingColor: 'var(--fx-delete-red)',
      onSelect: () => {
        const forget = () => {
          removeUser(server.id, saved.id)
          a.onGone()
        }
        if (saved.accessToken) void signOut({ server, user: saved }).finally(forget)
        else forget()
      },
    })
  }
  return items
}
