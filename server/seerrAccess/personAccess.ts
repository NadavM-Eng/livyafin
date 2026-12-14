// One person's request access in Seerr, for the admin panel's "Can request content" switch: what they can do now (read fresh from Seerr), and taking request permission away (only the request bits; every other bit written back as read).
import type { PersonAccess, SeerrAccessErrorCode } from '../../src/api/seerrAccess/types.ts'
import { GrantError, type JellyfinPerson } from './grantAccess.ts'
import { ownerActor } from './ownerActor.ts'
import { SeerrUnavailable, type SeerrClient } from './seerrClient.ts'
import type { UserDirectory } from './userDirectory.ts'
import { autoApproveOf, PERM } from './viewerRules.ts'

/**
 * Every bit that lets a person file a request in Seerr 3.1.0 (server/lib/permissions.ts): REQUEST, its film and show
 * halves, and the 4K ones (a 4K request is checked against REQUEST_4K or its film or show half, not REQUEST). Auto-approve, auto-request (useless
 * without REQUEST), issues and the rest stay as they are.
 */
export const REQUEST_BITS = PERM.REQUEST | PERM.REQUEST_MOVIE | PERM.REQUEST_TV | PERM.REQUEST_4K | PERM.REQUEST_4K_MOVIE | PERM.REQUEST_4K_TV

/** The permission set with request access taken away and nothing else changed. */
export const withoutRequest = (perms: number): number => perms & ~REQUEST_BITS

/** Seerr's owner (user 1) and its administrators can always request; their switch is not offered. */
export function stateOf(perms: number, seerrUserId: number): 'can_request' | 'cannot_request' | 'seerr_admin' {
  if (seerrUserId === 1 || (perms & PERM.ADMIN) !== 0) return 'seerr_admin'
  return (perms & REQUEST_BITS) !== 0 ? 'can_request' : 'cannot_request'
}

/** The person in Jellyfin as the grant reads them (`grant.person`: administrator's own token, disabled, shared, no password). */
export type JellyfinPersonCheck = (jellyfinUserId: string, adminAuthorization: string | undefined) => Promise<Pick<JellyfinPerson, 'name' | 'notEligible'>>

export interface PersonAccessOptions {
  client: SeerrClient
  directory: UserDirectory
  jellyfinPerson: JellyfinPersonCheck
}

const fail = (code: SeerrAccessErrorCode, message: string) => new GrantError(code, message)

export function createPersonAccess(opts: PersonAccessOptions) {
  const owner = ownerActor()

  async function permissionsOf(seerrUserId: number): Promise<number> {
    const read = await opts.client.call(owner, `/user/${seerrUserId}/settings/permissions`)
    const perms = (read.data as { permissions?: unknown } | null)?.permissions
    if (read.status !== 200 || !Number.isSafeInteger(perms)) throw fail('unknown', `Seerr did not give the permissions (${read.status})`)
    return perms as number
  }

  /**
   * The person's Seerr account: none, exactly one, or a conflict the owner must fix in Seerr. Reading the switch uses
   * the user list read at most once a minute; a revoke reads it fresh (security review 16, P2).
   */
  async function accountOf(jellyfinUserId: string, fresh: boolean): Promise<number | null> {
    await opts.directory.refresh(fresh)
    const found = opts.directory.peek(jellyfinUserId)
    if (found.kind === 'many') throw fail('account_conflict', 'More than one Seerr account is linked to this person')
    return found.kind === 'one' ? found.match.seerrUserId : null
  }

  const unavailable = (e: unknown): never => {
    if (e instanceof SeerrUnavailable) throw fail('unreachable', 'Seerr did not answer')
    throw e
  }

  return {
    /** What the switch shows: read fresh, never from the list of asks. */
    async status(jellyfinUserId: string, adminAuthorization: string | undefined): Promise<PersonAccess> {
      const { notEligible } = await opts.jellyfinPerson(jellyfinUserId, adminAuthorization)
      try {
        const seerrUserId = await accountOf(jellyfinUserId, false)
        if (seerrUserId === null) return { state: notEligible ? 'not_eligible' : 'no_account', notEligible, autoApprove: 'none', seerrUserId: null }
        const perms = await permissionsOf(seerrUserId)
        const state = stateOf(perms, seerrUserId)
        if (state === 'seerr_admin') return { state, notEligible: null, autoApprove: 'all', seerrUserId }
        if (notEligible) return { state: 'not_eligible', notEligible, autoApprove: 'none', seerrUserId, seerrCanRequest: state === 'can_request' }
        return { state, notEligible: null, autoApprove: state === 'can_request' ? autoApproveOf(perms) : 'none', seerrUserId }
      } catch (e) {
        return unavailable(e)
      }
    },

    /**
     * Takes request access away: the permissions read just now, the request bits cleared, the rest sent back as read
     * (Seerr replaces the whole set). Seerr's owner and administrators are refused; nothing to take is no write.
     */
    async revoke(jellyfinUserId: string): Promise<{ access: PersonAccess; changed: boolean }> {
      try {
        const seerrUserId = await accountOf(jellyfinUserId, true)
        if (seerrUserId === null) return { access: { state: 'no_account', notEligible: null, autoApprove: 'none', seerrUserId: null }, changed: false }
        const perms = await permissionsOf(seerrUserId)
        // the panel never offers it; refused here too
        if (stateOf(perms, seerrUserId) === 'seerr_admin') throw fail('forbidden', 'A Seerr administrator can always request')
        if ((perms & REQUEST_BITS) === 0) return { access: { state: 'cannot_request', notEligible: null, autoApprove: 'none', seerrUserId }, changed: false }
        const next = withoutRequest(perms)
        const w = await opts.client.call(owner, `/user/${seerrUserId}/settings/permissions`, { method: 'POST', body: { permissions: next } })
        const after = (w.data as { permissions?: unknown } | null)?.permissions
        if (w.status !== 200) throw fail('unknown', `Seerr refused the change (${w.status})`)
        const saved = Number.isSafeInteger(after) ? (after as number) : next
        return { access: { state: stateOf(saved, seerrUserId), notEligible: null, autoApprove: 'none', seerrUserId }, changed: true }
      } catch (e) {
        return unavailable(e)
      }
    },
  }
}

export type PersonAccessService = ReturnType<typeof createPersonAccess>
