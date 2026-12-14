// The signed-in person behind a request, asked the same way by every router: an address's failed tokens are blocked before Jellyfin is asked, and only a token Jellyfin does not know counts as a failure.
import type { Context } from 'hono'
import type { UserCheckResult } from './qcPopup/userCheck.ts'
import { clientAddress } from './requestInfo.ts'
import { limitKey, type RateLimiter } from './signup/rateLimit.ts'

export type SignedInPerson = Extract<UserCheckResult, { ok: true }>

/** Who is asking, or why not: too many failed tokens from this address (429), 401, 403, or Jellyfin did not answer (503). */
export type SignedIn =
  | { ok: true; person: SignedInPerson }
  | { ok: false; status: 401 | 403 | 429 | 503; reason: 'rate_limited' | 'unauthorized' | 'forbidden' | 'unavailable'; retryAfterS?: number }

export interface SignedInOptions {
  cfg: { trustProxy: boolean }
  checkUser: (authorization: string | undefined, o?: { fresh?: boolean }) => Promise<UserCheckResult>
  /** The router's own limiter of failed tokens per address (/64): counters are never shared between routers. */
  authFails: RateLimiter
  /** Ask Jellyfin now, past the cache (writes: security review 9, S4). */
  fresh?: boolean
}

/**
 * The order is the guard (security reviews 4 and 9): `blocked` before Jellyfin, so guessing tokens never reaches it;
 * `hit` only for a token Jellyfin does not know, so a Jellyfin that is down locks nobody out. Each router turns a
 * refusal into its own answer.
 */
export async function signedIn(c: Context, o: SignedInOptions): Promise<SignedIn> {
  const address = limitKey(clientAddress(c, o.cfg))
  const blocked = o.authFails.blocked(address)
  if (!blocked.ok) return { ok: false, status: 429, reason: 'rate_limited', retryAfterS: blocked.retryAfterS }
  const r = await o.checkUser(c.req.header('authorization'), o.fresh ? { fresh: true } : undefined)
  if (r.ok) return { ok: true, person: r }
  if (r.reason === 'unauthorized') o.authFails.hit(address)
  return { ok: false, status: r.reason === 'unauthorized' ? 401 : r.reason === 'forbidden' ? 403 : 503, reason: r.reason }
}
