// Giving a person request access in Seerr (admin side only, on an administrator's click): checked in Jellyfin first, imported into Seerr from Jellyfin if they have no account, then request permission added; the only writes our server makes in Seerr.
import type { AccessGrant, SeerrAccessErrorCode } from '../../src/api/seerrAccess/types.ts'
import { readJellyfinUser, tokenFromAuthorization } from '../adminCheck.ts'
import { isSharedAccount } from '../qcPopup/userCheck.ts'
import { ownerActor } from './ownerActor.ts'
import { SeerrUnavailable, type SeerrClient } from './seerrClient.ts'
import type { UserDirectory } from './userDirectory.ts'
import { autoApproveOf, canRequest, PERM } from './viewerRules.ts'

/** Design: docs/spec/auth/seerr-no-sign-in-plan.md 4; security review 9 (M4, M6, M7, Q2). */

export class GrantError extends Error {
  readonly code: SeerrAccessErrorCode
  constructor(code: SeerrAccessErrorCode, message: string) {
    super(message)
    this.name = 'GrantError'
    this.code = code
  }
}

/** Why a person may not get request access: a disabled account, a shared one, or one on our no-password list. */
export type NotEligible = 'disabled' | 'shared' | 'no_password'

export interface JellyfinPerson {
  id: string
  name: string
  notEligible: NotEligible | null
}

const NOT_ELIGIBLE: Record<NotEligible, string> = {
  disabled: 'This Jellyfin account is disabled',
  shared: 'This Jellyfin account is shared: it has no password, or may not change its own',
  no_password: 'This account was left without a password',
}

export interface GrantOptions {
  client: SeerrClient
  directory: UserDirectory
  /** Where this server reaches Jellyfin. */
  jellyfinUrl: string
  /** On our list of accounts left without a password (accessStore.ts). */
  noPassword: (jellyfinUserId: string) => boolean
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export function createGrant(opts: GrantOptions) {
  const base = opts.jellyfinUrl.replace(/\/+$/, '')
  const owner = ownerActor()

  /**
   * M7: the person as the approving administrator's own Jellyfin sees them (the exact Id Seerr will match), and why
   * they may not get request access, if they may not. Also the admin panel's "Can request content" status. `self`: read
   * with the person's own sign-in instead (GET /Users/Me), at the end of their sign-up (security review 17, S1).
   */
  async function readPerson(jellyfinUserId: string, authorization: string | undefined | null, self = false): Promise<JellyfinPerson> {
    const token = tokenFromAuthorization(authorization)
    if (!token) throw new GrantError('unauthorized', 'Sign in again')
    if (!/^[0-9a-f]{32}$/.test(jellyfinUserId)) throw new GrantError('invalid', 'Not a Jellyfin user id')
    const r = await readJellyfinUser(base, token, self ? 'Me' : jellyfinUserId, opts)
    if (!r.ok) {
      // an answer that is not a user counts as no such account, as Jellyfin's own 404
      if (r.status === 404 || r.status === 400 || r.status === 'not_json') throw new GrantError('user_gone', 'This Jellyfin account no longer exists')
      if (r.status === 401 || r.status === 403) throw new GrantError('forbidden', 'Jellyfin refused')
      throw new GrantError('unreachable', 'Jellyfin did not answer')
    }
    const u = r.user
    const id = u.Id
    // the exact string Seerr compares with its own Jellyfin list: 32 lowercase hex, and the person asked about
    if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id) || id !== jellyfinUserId) throw new GrantError('user_gone', 'This Jellyfin account no longer exists')
    // M4 / review 14 J1: a shared account (no password, or the switch "Can change their own name and password" off)
    // never gets request access; Jellyfin 12 says nothing about passwords, so our own list says who was left without one
    const notEligible = u.Policy?.IsDisabled === true ? 'disabled' : isSharedAccount(u) ? 'shared' : opts.noPassword(id) ? 'no_password' : null
    return { id, name: typeof u.Name === 'string' ? u.Name.slice(0, 120) : '', notEligible }
  }

  async function jellyfinUser(jellyfinUserId: string, authorization: string | undefined | null, self = false): Promise<JellyfinPerson> {
    const p = await readPerson(jellyfinUserId, authorization, self)
    if (p.notEligible) throw new GrantError('not_eligible', NOT_ELIGIBLE[p.notEligible])
    return p
  }

  /** The grant, and the person's Jellyfin name for the list; `grant.person` is the read alone. */
  async function grant(jellyfinUserId: string, adminAuthorization: string | undefined): Promise<{ grant: AccessGrant; name: string }> {
    const { id, name } = await jellyfinUser(jellyfinUserId, adminAuthorization)
    return { grant: await giveAccess(id), name }
  }

  /**
   * The sign-up "Requests" tick, given when the person finishes (security review 17, S1): the administrator's tick is
   * the authorization, the person's own sign-in the read (the same Id and rules as M7). Never from a viewer route.
   */
  async function afterSignup(jellyfinUserId: string, personAuthorization: string | undefined | null): Promise<{ grant: AccessGrant; name: string }> {
    const { id, name } = await jellyfinUser(jellyfinUserId, personAuthorization, true)
    return { grant: await giveAccess(id), name }
  }
  return Object.assign(grant, { person: (id: string, adminAuthorization: string | undefined) => readPerson(id, adminAuthorization), afterSignup })

  async function giveAccess(id: string): Promise<AccessGrant> {
    try {
      await opts.directory.refresh(true)
      let found = opts.directory.peek(id)
      let imported = false
      if (found.kind === 'many') throw new GrantError('account_conflict', 'More than one Seerr account is linked to this person')
      if (found.kind === 'none') {
        // one id at a time (a name clash fails part-way in Seerr otherwise)
        const r = await opts.client.call(owner, '/user/import-from-jellyfin', { method: 'POST', body: { jellyfinUserIds: [id] } })
        if (r.status !== 201 && r.status !== 200) throw new GrantError('unknown', `Seerr refused the import (${r.status})`)
        imported = true
        await opts.directory.refresh(true)
        found = opts.directory.peek(id)
        if (found.kind === 'many') throw new GrantError('account_conflict', 'More than one Seerr account is linked to this person')
        if (found.kind !== 'one') throw new GrantError('unknown', 'Seerr did not make the account')
      }
      const seerrUserId = found.match.seerrUserId
      // Seerr's owner can request already, and Seerr refuses to change its permissions
      if (seerrUserId === 1) return { seerrUserId, imported, autoApprove: 'all' }
      const read = await opts.client.call(owner, `/user/${seerrUserId}/settings/permissions`)
      const current = (read.data as { permissions?: unknown } | null)?.permissions
      if (read.status !== 200 || !Number.isSafeInteger(current)) throw new GrantError('unknown', `Seerr did not give the permissions (${read.status})`)
      let perms = current as number
      if (!canRequest(perms)) {
        // Q2: request permission added to the set just read, nothing removed (Seerr replaces the whole set)
        const w = await opts.client.call(owner, `/user/${seerrUserId}/settings/permissions`, { method: 'POST', body: { permissions: perms | PERM.REQUEST } })
        const after = (w.data as { permissions?: unknown } | null)?.permissions
        if (w.status !== 200) throw new GrantError('unknown', `Seerr refused the permission (${w.status})`)
        perms = Number.isSafeInteger(after) ? (after as number) : perms | PERM.REQUEST
      }
      return { seerrUserId, imported, autoApprove: autoApproveOf(perms) }
    } catch (e) {
      if (e instanceof SeerrUnavailable) throw new GrantError('unreachable', 'Seerr did not answer')
      throw e
    }
  }
}

export type Grant = ReturnType<typeof createGrant>
