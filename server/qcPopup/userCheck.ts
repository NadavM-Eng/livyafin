// Who is asking: the token from the app's Jellyfin Authorization header, asked of Jellyfin's /Users/Me (id, name, administrator, disabled, shared account); answers for working tokens are cached 60 s unless a fresh check is asked for.
import { createTokenCache, readJellyfinUser, refusalReason, tokenFromAuthorization } from '../adminCheck.ts'

type UserCheckOk = {
  ok: true
  userId: string
  name: string
  isAdmin: boolean
  /** A shared account (isSharedAccount): it never acts in Seerr and cannot ask for access (security review 9 M4, review 14 J1). */
  shared: boolean
}

export type UserCheckResult = UserCheckOk | { ok: false; reason: 'unauthorized' | 'forbidden' | 'unavailable' }

export interface UserCheckOptions {
  /** Where this server reaches Jellyfin, no trailing slash. */
  jellyfinUrl: string
  fetchImpl?: typeof fetch
  now?: () => number
  timeoutMs?: number
}

const CACHE_MAX = 500

/** The parts of a Jellyfin UserDto that say whether an account is shared. */
export interface SharedAccountFields {
  HasPassword?: unknown
  Policy?: { EnableUserPreferenceAccess?: unknown } | null
}

/**
 * Security review 14 (J1), replacing review 9's "no password, no Seerr" (M4): an account is shared when it has no
 * password, or when an administrator switched off "Can change their own name and password"
 * (Policy.EnableUserPreferenceAccess, which only an administrator can change). Jellyfin 12 answers HasPassword true for
 * every account (UserDto.cs, v12.4), so there the switch alone decides; on 10.11 either one does. Only a plain `true`
 * counts for a personal account: anything missing or odd is shared.
 */
export function isSharedAccount(u: SharedAccountFields | null | undefined): boolean {
  return u?.HasPassword !== true || u.Policy?.EnableUserPreferenceAccess !== true
}

/**
 * Security review 4, Q7: a check of its own, not a loosened admin check (the admin routes keep theirs). Only working
 * tokens are cached, under a SHA-256 of the token, never the token itself; the cache is bounded.
 */
export function createUserCheck(opts: UserCheckOptions) {
  const base = opts.jellyfinUrl.replace(/\/+$/, '')
  const cache = createTokenCache<UserCheckOk>(CACHE_MAX, opts.now ?? Date.now)

  /** `fresh`: ask Jellyfin now, past the cache (writes, security review 9, S4); a working answer is cached again. */
  return async function checkUser(authorization: string | undefined | null, o: { fresh?: boolean } = {}): Promise<UserCheckResult> {
    const token = tokenFromAuthorization(authorization)
    if (!token) return { ok: false, reason: 'unauthorized' }
    const hit = cache.get(token, o.fresh)
    if (hit) return { ...hit }
    const r = await readJellyfinUser(base, token, 'Me', opts)
    if (!r.ok) return { ok: false, reason: refusalReason(r.status) }
    const name = r.user.Name
    if (!r.id || typeof name !== 'string' || !name) return { ok: false, reason: 'unavailable' }
    if (r.user.Policy?.IsDisabled === true) return { ok: false, reason: 'forbidden' }
    // anything but a plain true is "not an administrator" for the admin routes; here the safe side is the other one:
    // no policy at all means no pop-up (Q2)
    const answer: UserCheckOk = { ok: true, userId: r.id, name, isAdmin: r.user.Policy?.IsAdministrator !== false, shared: isSharedAccount(r.user) }
    cache.set(token, answer)
    return { ...answer }
  }
}

export type UserCheck = ReturnType<typeof createUserCheck>
