// Shapes of "Request content without a Seerr sign-in" (/wh-api/seerr-admin, /wh-api/seerr-access), shared by our server, the app and the admin panel: the Seerr connection, people asking for access, and the errors.

/** Design: docs/spec/auth/seerr-no-sign-in-plan.md (security review pending: names may still change). */

/**
 * How the stored Seerr key stands: works, Seerr refused it, Seerr did not answer, or none is stored. And three states
 * where the key works but our server will not act for viewers (security review 9):
 * - `csrf_on`: Seerr's CSRF protection refuses server-to-server writes; reading works, requests and approvals do not.
 * - `jellyfin_login_off`: Seerr's "Enable Jellyfin sign-in" is off (S2).
 * - `unsafe`: Seerr did not act as the account our server named (S3); server mode is off until a check passes.
 */
export const SEERR_CONNECTION_STATES = ['ok', 'bad_key', 'unreachable', 'not_configured', 'csrf_on', 'jellyfin_login_off', 'unsafe'] as const
export type SeerrConnectionState = (typeof SEERR_CONNECTION_STATES)[number]

/** The admin panel's "Connect Seerr". The key itself is write-only: no answer ever holds it, nor any part of it. */
export interface SeerrConnection {
  configured: boolean
  /** `env`: SEERR_API_KEY in the server's settings (read-only in the panel); `admin`: set in the panel. */
  source: 'env' | 'admin' | null
  state: SeerrConnectionState
  /** ISO time of the last check against Seerr. */
  checkedAt: string | null
  seerrVersion: string | null
  /** The display name of the Seerr account the key acts as for the server's own calls, when Seerr says. */
  keyUser: string | null
  /** Seerr's address as our server reaches it (its SEERR_URL), shown read-only to administrators; null when unset. */
  address: string | null
  /** How many accounts Seerr has, from the last check; null when unknown. */
  seerrUsers: number | null
  /**
   * Jellyfin accounts linked to more than one Seerr account (security review 9, M6): those people are refused until the
   * owner fixes it in Seerr. Null when unknown.
   */
  duplicateLinks: number | null
}

/** "Test" of a key before keeping it: nothing is stored. */
export interface SeerrKeyTest {
  ok: boolean
  state: SeerrConnectionState
  seerrVersion: string | null
}

/** The person's optional line, and the owner's decline reason: plain text, at most this many characters. */
export const ACCESS_NOTE_MAX = 200
/** After a decline, a person may ask again this many days later. */
export const ASK_AGAIN_DAYS = 7

/**
 * Why a row exists: the person asked (no Seerr account, or one without request permission; decided by our server), or
 * an administrator gave access directly with the sign-up approval's "Requests" tick (`granted`, security review 9
 * addendum: every grant is on the list, with who gave it), or took it away with the person page's "Can request content"
 * switch (`revoked`, a declined row with who and when).
 */
export const ACCESS_REASONS = ['no_account', 'no_permission', 'granted', 'revoked'] as const
export type AccessReason = (typeof ACCESS_REASONS)[number]

export const ACCESS_STATES = ['waiting', 'approved', 'declined'] as const
export type AccessState = (typeof ACCESS_STATES)[number]

/** One person's ask, as the admin panel lists it. Dates are ISO strings. */
export interface AccessRow {
  id: string
  jellyfinUserId: string
  /** The Jellyfin name when they asked. */
  name: string
  reason: AccessReason
  /** What the person wrote, if anything: plain text, at most 200 characters. */
  note: string | null
  state: AccessState
  createdAt: string
  decidedAt: string | null
  /** The Jellyfin id of the administrator who decided (approved, declined, or gave access at sign-up). */
  decidedBy: string | null
  declineReason: string | null
  /** After approval: what the person ended up with in Seerr (security review 9, Q2); null before. */
  granted: AccessGrant | null
}

/**
 * What an approval (or the sign-up "Requests" tick) left the person with in Seerr. `autoApprove` matters: Seerr's own
 * default permissions may approve their requests at once, which starts downloads without anyone looking.
 */
export interface AccessGrant {
  seerrUserId: number
  /** A new Seerr account was made (imported from Jellyfin) rather than an existing one given permission. */
  imported: boolean
  autoApprove: 'all' | 'movies' | 'tv' | 'none'
}

export interface AccessCount {
  waiting: number
}

/** The viewer's own standing. `none`: never asked (or their ask was removed). */
export interface MyAccess {
  state: 'none' | AccessState
  reason: AccessReason | null
  at: string | null
  /** After a decline: when they may ask again. */
  canAskAgainAt: string | null
  /** After a decline: the owner's optional reason, shown to the person ("From the owner: …", designer). */
  ownerNote: string | null
}

/**
 * `{ code, message }` codes of these routes, with the status our server answers each with.
 * "Already has access" on approve is not an error: the row is approved.
 */
export const SEERR_ACCESS_ERROR_STATUS = {
  bad_key: 400,
  unreachable: 502,
  env_key: 409,
  not_configured: 409,
  csrf_on: 409,
  jellyfin_login_off: 409,
  unsafe: 409,
  user_gone: 410,
  not_eligible: 409,
  account_conflict: 409,
  too_soon: 409,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  invalid: 400,
  rate_limited: 429,
  cross_origin: 403,
  too_many: 409,
  unknown: 0,
} as const satisfies Record<string, number>
export type SeerrAccessErrorCode = keyof typeof SEERR_ACCESS_ERROR_STATUS
export const SEERR_ACCESS_ERRORS = Object.keys(SEERR_ACCESS_ERROR_STATUS) as SeerrAccessErrorCode[]

/**
 * One person's request access in Seerr, for the person page's switch: can request, cannot (or has no Seerr account
 * yet: turning it on adds one), Seerr's owner or an administrator (always can; no switch), or an account that may
 * never get request access here (shared or disabled).
 */
export interface PersonAccess {
  state: 'can_request' | 'cannot_request' | 'no_account' | 'seerr_admin' | 'not_eligible'
  /** `no_password`: on our list of accounts left without a password (Jellyfin 12); an administrator takes them off. */
  notEligible: 'shared' | 'disabled' | 'no_password' | null
  /** Whose requests Seerr approves at once (with `can_request`). */
  autoApprove: AccessGrant['autoApprove']
  seerrUserId: number | null
  /**
   * With `not_eligible`: Seerr itself would still let them request (outside this app, e.g. on Seerr's own site), so
   * the switch shows on and can only be turned off (security review 17, S2).
   */
  seerrCanRequest?: boolean
}

/** The administrator's side (behind the admin check). */
export interface SeerrAccessAdminApi {
  /** `check`: ask Seerr now ("Test again"); otherwise the last answer (cached a few minutes). */
  getConnection(check?: boolean): Promise<SeerrConnection>
  testKey(apiKey: string): Promise<SeerrKeyTest>
  /** Tested again before it is kept; `bad_key`, `unreachable`, or `env_key` (409) otherwise. */
  saveKey(apiKey: string): Promise<SeerrConnection>
  removeKey(): Promise<SeerrConnection>
  count(): Promise<AccessCount>
  list(states?: AccessState[]): Promise<AccessRow[]>
  /** Imports the person into Seerr with Seerr's default permissions, or adds request permission. */
  approve(id: string): Promise<AccessRow>
  decline(id: string, opts?: { reason?: string }): Promise<AccessRow>
  /** Removes a decided row. */
  remove(id: string): Promise<void>
  /**
   * The sign-up approval's "Requests" tick: the same as approving an ask (import from Jellyfin, then request
   * permission, no 4K) for a Jellyfin account the administrator has just made. Already able to request: nothing changes.
   */
  grant(jellyfinUserId: string): Promise<AccessGrant>
  /** Live: `changed {"rev":n}` whenever the list changed, like the sign-up admin stream. */
  events(onChange: (rev: number) => void, signal: AbortSignal, onStatus?: (live: boolean) => void): Promise<void>
  /** Accounts left without a password (Jellyfin 12 no longer says which), newest first. */
  noPasswordList(): Promise<NoPasswordMark[]>
  /** Takes someone off that list once an administrator knows they have a password now. */
  clearNoPassword(jellyfinUserId: string): Promise<void>
  /** The person page's "Can request content" switch: what this person can do in Seerr now, read fresh. */
  person(jellyfinUserId: string): Promise<PersonAccess>
  /** Takes request access away (only the request bits; recorded as a `revoked` row). Turning it on is `grant`. */
  revoke(jellyfinUserId: string): Promise<PersonAccess>
}

/** The viewer's side (the app's own Jellyfin authorization). */
export interface SeerrAccessViewerApi {
  mine(): Promise<MyAccess>
  /** Waiting already: answers the same ask. Before `canAskAgainAt`: `too_soon`. Able to request already: `approved`, nothing stored. */
  ask(note?: string): Promise<MyAccess>
  /** "Cancel the request" while it waits (designer, board RQ-Access 2): the ask is gone, as if never made. */
  cancel(): Promise<MyAccess>
  /**
   * Puts the signed-in person on our list of accounts without a password, just before the sign-up or reset finish
   * leaves theirs empty (Jellyfin 12 no longer says which accounts have one). Only an administrator takes them off.
   */
  markNoPassword(): Promise<void>
}

/**
 * An account the person left without a password, as our app saw it happen. On this list, Request content is refused
 * (asking, approving and the sign-up "Requests" tick included) until an administrator takes them off.
 */
export interface NoPasswordMark {
  jellyfinUserId: string
  /** The Jellyfin name at the time. */
  name: string
  at: string
}
