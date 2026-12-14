// "Remove password" on the user page: the password is removed, then (ticked by default) the account is marked shared by switching off "Can change their own name and password", read back like Add user does (security review 15 J8).
import type { UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'

/** The Jellyfin calls this needs, made with the owner's token (tests pass fakes). */
export interface RemovePasswordCalls {
  resetPassword(userId: string): Promise<void>
  /** Switches off EnableUserPreferenceAccess through the policy queue (a fresh read, one field changed). */
  markShared(userId: string): Promise<void>
  getPolicy(userId: string): Promise<UserPolicy | null>
}

/** The password is gone but the shared mark did not stick: the account may still claim itself a password. */
export class SharedMarkError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'SharedMarkError'
  }
}

/**
 * Removes the password; with `shared`, then switches off EnableUserPreferenceAccess and reads it back. On Jellyfin 12 the
 * switch is the only mark of an account without a password (HasPassword is always true there). A failure after the
 * password is gone is a SharedMarkError, so the page can say the password went but the switch is still on.
 */
export async function removePassword(calls: RemovePasswordCalls, userId: string, shared: boolean): Promise<void> {
  await calls.resetPassword(userId)
  if (!shared) return
  try {
    await calls.markShared(userId)
    const back = await calls.getPolicy(userId)
    if (back?.EnableUserPreferenceAccess !== false) throw new Error('The account may still change its own password')
  } catch (e) {
    throw new SharedMarkError(e)
  }
}
