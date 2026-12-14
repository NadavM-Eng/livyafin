// The Jellyfin account calls Add user and sign-up approval share, made with the owner's own token (create, password, policy, delete, unlock), the one random password, and the "saved policy equals sent" check.
import type { Api } from '@jellyfin/sdk'
import type { UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'
import { getUserApi } from '@jellyfin/sdk/lib/utils/api/user-api'
import { httpStatus } from '../../../lib/errors'
import { normaliseId } from './ids'

/** A password made in this browser: 24 random bytes, base64url (32 characters). Approval's one-time passwords and Add user's throwaway. */
export function oneTimePassword(): string {
  const b = new Uint8Array(24)
  globalThis.crypto.getRandomValues(b)
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const sameIds = (a: readonly string[] | null | undefined, b: readonly string[] | null | undefined) => {
  const x = new Set((a ?? []).map((id) => normaliseId(id) ?? id))
  const y = new Set((b ?? []).map((id) => normaliseId(id) ?? id))
  return x.size === y.size && [...x].every((id) => y.has(id))
}

const CHECKED = [
  'EnableAllFolders',
  'IsAdministrator',
  'IsDisabled',
  'IsHidden',
  'EnableContentDownloading',
  'EnableLiveTvAccess',
  'MaxActiveSessions',
  'EnableContentDeletion',
  'EnableRemoteControlOfOtherUsers',
  'EnableLiveTvManagement',
  // an account without a password is marked shared by this switch (security review 14 J3)
  'EnableUserPreferenceAccess',
] as const satisfies readonly (keyof UserPolicy)[]

/** The fields where the saved policy differs from the one sent (empty: it holds exactly what was asked). */
export function policyMismatch(saved: UserPolicy | null | undefined, sent: UserPolicy): string[] {
  if (!saved) return ['Policy']
  const out: string[] = CHECKED.filter((k) => (saved[k] ?? null) !== (sent[k] ?? null))
  if (!sameIds(saved.EnabledFolders, sent.EnabledFolders)) out.push('EnabledFolders')
  if (!sameIds(saved.EnableContentDeletionFromFolders, sent.EnableContentDeletionFromFolders)) out.push('EnableContentDeletionFromFolders')
  return out
}

/** The Jellyfin calls approval needs, made with the owner's token (tests pass fakes). */
export interface JellyfinAccounts {
  create(name: string, password: string): Promise<string>
  /** Never empty: an empty password is refused before Jellyfin is asked (removing one is `removePassword`). */
  setPassword(userId: string, password: string): Promise<void>
  getPolicy(userId: string): Promise<UserPolicy | null>
  setPolicy(userId: string, policy: UserPolicy): Promise<void>
  /** 'gone' when the account did not exist (any more). */
  remove(userId: string): Promise<'removed' | 'gone'>
  /**
   * Enables a disabled account from a fresh read of its policy: IsDisabled false and InvalidLoginAttemptCount 0 (a
   * policy write copies the count from the body, UserManager.cs:829). False when it was not disabled.
   */
  unlock(userId: string): Promise<boolean>
}

const refuseEmpty = (password: string) => {
  if (!password) throw new Error('An empty password is refused')
}

/** The account calls on the session's api; `removePassword` is only for Add user's account without a password. */
export function makeJellyfinAccounts(api: Api): JellyfinAccounts & { removePassword(userId: string): Promise<void> } {
  const users = getUserApi(api)
  return {
    create: async (name, password) => {
      refuseEmpty(password)
      const id = normaliseId((await users.createUserByName({ createUserByName: { Name: name, Password: password } })).data.Id)
      if (!id) throw new Error('Jellyfin returned no user id')
      return id
    },
    setPassword: async (userId, password) => {
      refuseEmpty(password)
      await users.updateUserPassword({ userId, updateUserPassword: { NewPw: password } })
    },
    removePassword: async (userId) => {
      await users.updateUserPassword({ userId, updateUserPassword: { ResetPassword: true } })
    },
    getPolicy: async (userId) => (await users.getUserById({ userId })).data.Policy ?? null,
    setPolicy: async (userId, userPolicy) => {
      await users.updateUserPolicy({ userId, userPolicy })
    },
    unlock: async (userId) => {
      const policy = (await users.getUserById({ userId })).data.Policy
      if (!policy?.IsDisabled) return false
      await users.updateUserPolicy({ userId, userPolicy: { ...policy, IsDisabled: false, InvalidLoginAttemptCount: 0 } })
      return true
    },
    remove: async (userId) => {
      try {
        await users.deleteUser({ userId })
        return 'removed'
      } catch (e) {
        // 404: no such account any more; 400: not an account id at all (Jellyfin cannot parse it), so nothing to delete either
        const status = httpStatus(e)
        if (status === 404 || status === 400) return 'gone'
        throw e
      }
    },
  }
}
