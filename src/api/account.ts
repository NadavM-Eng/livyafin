// A signed-in person changes their own name or password: the checks before sending, Jellyfin's answers as plain codes, and the browser's saved copies of the name.
import type { Api } from '@jellyfin/sdk'
import { getUserApi } from '@jellyfin/sdk/lib/utils/api/user-api'
import { isValidUsername, mixesScripts, USERNAME_MAX, USERNAME_MIN } from './signup'
import { patchCurrentUser, patchUser, useSessionStore } from '../stores/session'
import { sameId } from '../lib/ids'
import { serverHidesPasswordState } from '../lib/serverVersion'
import { httpStatus } from '../lib/errors'
import { sameName } from '../lib/names'

export type NameProblem = 'length' | 'chars' | 'script' | 'case'
/** The string key that says what is wrong with a name (sign-up has no current name, so never `case`). */
export const NAME_PROBLEM_KEY: Record<NameProblem, string> = { length: 'web_signup_err_name', chars: 'web_signup_err_name_chars', script: 'web_signup_err_name_script', case: 'web_account_name_case' }
/** `unknown`: Jellyfin 12, which answers "has a password" for every account (serverHidesPasswordState). */
export type OwnPasswordState = 'set' | 'none' | 'unknown'
export type PasswordProblem = 'empty' | 'mismatch'
/** `wrong-password`: the current one did not match. `not-allowed`: Jellyfin refuses this account's own changes. `name-unavailable`: taken or not accepted (Jellyfin answers both with the same 400). */
export type AccountFailure = 'wrong-password' | 'not-allowed' | 'name-unavailable' | 'failed'

/** The name as it will be sent: Unicode-normalised and trimmed. */
export const cleanName = (name: string) => name.normalize('NFC').trim()

/** The same rules as the sign-up form; null when the name is fine. */
export function nameProblem(name: string, current?: string | null): NameProblem | null {
  const n = cleanName(name)
  const len = [...n].length
  if (len < USERNAME_MIN || len > USERNAME_MAX) return 'length'
  if (mixesScripts(n)) return 'script'
  if (!isValidUsername(n)) return 'chars'
  // Jellyfin refuses a name that differs from the person's own only in capital letters (UserManager.cs)
  if (current && n !== cleanName(current) && sameName(n, current)) return 'case'
  return null
}

/** Any length, never empty: removing a password from an internet-facing account stays the administrator's job. */
export function passwordProblem(next: string, again: string): PasswordProblem | null {
  if (!next) return 'empty'
  return next === again ? null : 'mismatch'
}

export function accountFailure(e: unknown, kind: 'name' | 'password'): AccountFailure {
  const s = httpStatus(e)
  if (kind === 'name') return s === 400 ? 'name-unavailable' : s === 403 ? 'not-allowed' : 'failed'
  // 403 answers both "wrong current password" and "not allowed"; the row is hidden where it is not allowed
  return s === 403 || s === 401 ? 'wrong-password' : 'failed'
}

/** Read the user fresh, then send it back with the new name (Jellyfin replaces the whole user). */
export async function renameSelf(api: Api, userId: string, name: string): Promise<void> {
  const users = getUserApi(api)
  const fresh = (await users.getUserById({ userId })).data
  await users.updateUser({ userId, userDto: { ...fresh, Name: cleanName(name) } })
}

/** Whether the signed-in account has a password, as far as its server says: Jellyfin 10.11 says, 12 does not. */
export function ownPasswordState(dto: { HasPassword?: boolean | null } | null | undefined, serverVersion: string | null | undefined): OwnPasswordState {
  if (serverHidesPasswordState(serverVersion)) return 'unknown'
  // only an explicit false: a server that does not say is treated as asking for the current one
  return dto?.HasPassword === false ? 'none' : 'set'
}

/**
 * `current` null: no current password is sent; Jellyfin then checks an empty one (UserController.cs: `CurrentPw ?? ""`),
 * which works only for an account without a password. Jellyfin signs the account out on its other devices.
 */
export async function changeOwnPassword(api: Api, userId: string, current: string | null, next: string): Promise<void> {
  await getUserApi(api).updateUserPassword({ userId, updateUserPassword: current === null ? { NewPw: next } : { CurrentPw: current, NewPw: next } })
}

/** Everything in this browser that shows the person's name: the saved user (circles, header) and the open session. */
export function applyNewName(serverId: string, userId: string, name: string): void {
  patchUser(serverId, userId, { name })
  patchCurrentUser(userId, { Name: name }, { name })
}

/** The open session now knows the account has a password; the sign-in page no longer signs it in with one press. */
export function applyHasPassword(userId: string): void {
  const current = useSessionStore.getState().current
  if (current && sameId(current.user.id, userId)) patchUser(current.server.id, userId, { emptyPassword: false })
  patchCurrentUser(userId, { HasPassword: true, HasConfiguredPassword: true })
}

export type PictureFailure = 'not-allowed' | 'failed'

/** 403: Jellyfin refuses this account its own picture (EnableUserPreferenceAccess is off). */
export const pictureFailure = (e: unknown): PictureFailure => (httpStatus(e) === 403 ? 'not-allowed' : 'failed')

/** Everything in this browser that shows the person's picture: the saved user (circles, sidebar) and the open session. `tag` null: no picture. */
export function applyNewPicture(serverId: string, userId: string, tag: string | null): void {
  patchUser(serverId, userId, { primaryImageTag: tag })
  patchCurrentUser(userId, { PrimaryImageTag: tag }, { primaryImageTag: tag })
}

/** All three rows hide where Jellyfin would refuse them (a user without access to their own preferences); Jellyfin's check for the picture is the same. */
export const mayEditOwnAccount = (dto: { Policy?: { EnableUserPreferenceAccess?: boolean } | null } | null | undefined) => dto?.Policy?.EnableUserPreferenceAccess !== false
