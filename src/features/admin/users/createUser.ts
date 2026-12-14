// "Add user" in a safe order: the account is made with a throwaway password nobody knows, its libraries (and, without a password, the shared-account mark) are saved and read back, and only then does it get the password the owner typed; any failure on the way deletes it again.
import type { UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'
import { oneTimePassword, policyMismatch } from '../api/accounts'

/** The Jellyfin calls this needs, made with the owner's token (tests pass fakes). */
export interface NewUserCalls {
  create(name: string, password: string): Promise<string>
  getPolicy(userId: string): Promise<UserPolicy | null>
  setPolicy(userId: string, policy: UserPolicy): Promise<void>
  /** null leaves the account without a password (the dialog allows that, with its warning). */
  setPassword(userId: string, password: string | null): Promise<void>
  remove(userId: string): Promise<void>
}

export interface NewUser {
  name: string
  /** Empty: no password. */
  password: string
  allFolders: boolean
  folders: readonly string[]
  /** Wrong passwords before Jellyfin disables the account; -1 = never (the owner's default, O-95). */
  lockoutAfter?: number
}

export type CreateStep = 'create' | 'policy' | 'verify' | 'password'

/** Where adding stopped; `removed` says whether the half-made account was deleted again (false: it is still there). */
export class CreateUserError extends Error {
  readonly step: CreateStep
  readonly removed: boolean
  readonly userId: string | null
  readonly cause: unknown
  constructor(step: CreateStep, removed: boolean, userId: string | null, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'CreateUserError'
    this.step = step
    this.removed = removed
    this.userId = userId
    this.cause = cause
  }
}

/**
 * Jellyfin gives a new account every library (EnableAllFolders true) until its policy is saved, and an account made
 * without a password can be signed in to with an empty one. So: create with a throwaway password; read the fresh
 * policy; save it with exactly the chosen libraries; read it back and compare; only then set the owner's password
 * (or none). If any step fails, the account is deleted. Returns the new user's id.
 *
 * Without a password the account is shared: it may not change its own name or password (EnableUserPreferenceAccess
 * off), so nobody can claim it by setting one. That switch is the only mark of a shared account Jellyfin 12 keeps, where
 * HasPassword is always true (security review 14 J3).
 */
export async function createUserSafely(calls: NewUserCalls, user: NewUser, makePassword: () => string = oneTimePassword): Promise<string> {
  let id: string
  try {
    id = await calls.create(user.name, makePassword())
  } catch (e) {
    throw new CreateUserError('create', false, null, e)
  }
  const undo = async (step: CreateStep, e: unknown): Promise<never> => {
    let removed = true
    try {
      await calls.remove(id)
    } catch {
      removed = false
    }
    throw new CreateUserError(step, removed, id, e)
  }

  const folders = user.allFolders ? [] : [...user.folders]
  const shared = !user.password
  let sent: UserPolicy
  try {
    const base = await calls.getPolicy(id)
    if (!base) throw new Error('No policy')
    sent = {
      ...base,
      EnableAllFolders: user.allFolders,
      EnabledFolders: folders,
      LoginAttemptsBeforeLockout: user.lockoutAfter ?? -1,
      ...(shared ? { EnableUserPreferenceAccess: false } : {}),
    }
    await calls.setPolicy(id, sent)
  } catch (e) {
    return undo('policy', e)
  }
  try {
    // the libraries, the shared mark and every field approval checks, as sent
    const diff = policyMismatch(await calls.getPolicy(id), sent)
    if (diff.length) throw new Error(`Saved policy differs: ${diff.join(', ')}`)
  } catch (e) {
    return undo('verify', e)
  }
  try {
    await calls.setPassword(id, user.password || null)
  } catch (e) {
    return undo('password', e)
  }
  return id
}
