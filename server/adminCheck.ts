// Who is asking: only the token from the app's Jellyfin Authorization header goes to Jellyfin (/Users/Me, or one user), working answers are kept a minute under a SHA-256 of the token; and the administrator check built on that.
import { createHash } from 'node:crypto'

export type AdminCheckResult = { ok: true; userId: string } | { ok: false; reason: 'unauthorized' | 'forbidden' | 'unavailable' }

export interface AdminCheckOptions {
  /** Where this server reaches Jellyfin (JELLYFIN_INTERNAL_URL, else JELLYFIN_URL), no trailing slash. */
  jellyfinUrl: string
  fetchImpl?: typeof fetch
  now?: () => number
  timeoutMs?: number
}

const CACHE_MS = 60_000
const CACHE_MAX = 200

/**
 * The token from `Authorization: MediaBrowser …, Token="…"` (the admin panel sends the app's own header). Only the
 * token is used: Jellyfin renames the stored device when a request's Device or Version differ (AuthorizationContext.cs:152-178).
 */
export function tokenFromAuthorization(header: string | undefined | null): string | null {
  if (!header) return null
  const m = /^\s*(?:MediaBrowser|Emby)\s+(.*)$/i.exec(header)
  if (!m) return null
  const t = /(?:^|,)\s*Token\s*=\s*"([^"]*)"/i.exec(m[1])
  const token = t?.[1]?.trim()
  // Jellyfin tokens are 32 hex characters; anything outside a sane size is not sent on.
  return token && token.length >= 16 && token.length <= 128 && /^[\w.-]+$/.test(token) ? token : null
}

/** Jellyfin ids come with or without dashes; the panel and the store use the 32-character form. */
function normalizeId(id: unknown): string | null {
  if (typeof id !== 'string') return null
  const hex = id.replace(/-/g, '').toLowerCase()
  return /^[0-9a-f]{32}$/.test(hex) ? hex : null
}

/** The fields of Jellyfin's UserDto our checks read. */
export interface JellyfinUserDto {
  Id?: unknown
  Name?: unknown
  HasPassword?: unknown
  Policy?: { IsAdministrator?: unknown; IsDisabled?: unknown; EnableUserPreferenceAccess?: unknown } | null
}

/**
 * Jellyfin's answer about one user. `id` is its Id in the 32-character form, null when it has none. A refusal is the
 * HTTP status, `no_answer` (none, or not in time) or `not_json` (a 2xx that is not a user).
 */
export type JellyfinUserRead = { ok: true; user: JellyfinUserDto; id: string | null } | { ok: false; status: number | 'no_answer' | 'not_json' }

/**
 * GET /Users/{who} (`Me`, or a user id in its 32-character form) with only the token, 10 s at most, never following a
 * redirect; any other `who` is refused with 400 without asking Jellyfin. Shared by the administrator check, the user
 * check (qcPopup/userCheck.ts) and the Seerr access grant (seerrAccess/grantAccess.ts). It checks nothing about the
 * account: every caller must refuse or flag a disabled one (`Policy.IsDisabled`) and compare the id it got back.
 */
export async function readJellyfinUser(
  base: string,
  token: string,
  who: string,
  o: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<JellyfinUserRead> {
  // security review 20, S1: nothing but these two forms ever reaches Jellyfin's path
  if (who !== 'Me' && !/^[0-9a-f]{32}$/.test(who)) return { ok: false, status: 400 }
  let res: Response
  try {
    res = await (o.fetchImpl ?? fetch)(`${base}/Users/${who}`, {
      headers: { Authorization: `MediaBrowser Token="${token}"`, Accept: 'application/json' },
      signal: AbortSignal.timeout(o.timeoutMs ?? 10_000),
      redirect: 'error',
    })
  } catch {
    return { ok: false, status: 'no_answer' }
  }
  if (!res.ok) return { ok: false, status: res.status }
  let user: unknown
  try {
    user = await res.json()
  } catch {
    return { ok: false, status: 'not_json' }
  }
  if (!user || typeof user !== 'object') return { ok: false, status: 'not_json' }
  return { ok: true, user: user as JellyfinUserDto, id: normalizeId((user as JellyfinUserDto).Id) }
}

/** The administrator and user checks read a refusal the same way: 401 is a token Jellyfin does not know, 403 a forbidden account. */
export function refusalReason(status: number | 'no_answer' | 'not_json'): 'unauthorized' | 'forbidden' | 'unavailable' {
  return status === 401 ? 'unauthorized' : status === 403 ? 'forbidden' : 'unavailable'
}

/**
 * Working answers for a minute, under a SHA-256 of the token (never the token itself), at most `max` of them.
 * `get(token, skip)`: with `skip` the old answer is forgotten and Jellyfin is asked again.
 */
export function createTokenCache<T>(max: number, now: () => number) {
  const cache = new Map<string, { value: T; until: number }>()
  const keyOf = (token: string) => createHash('sha256').update(token).digest('hex')
  return {
    get(token: string, skip = false): T | null {
      const key = keyOf(token)
      const hit = cache.get(key)
      if (hit && hit.until > now() && !skip) return hit.value
      if (hit) cache.delete(key)
      return null
    },
    set(token: string, value: T) {
      const t = now()
      if (cache.size >= max) {
        for (const [k, v] of cache) if (v.until <= t) cache.delete(k)
        if (cache.size >= max) cache.delete(cache.keys().next().value as string)
      }
      cache.set(keyOf(token), { value, until: t + CACHE_MS })
    },
  }
}

export function createAdminCheck(opts: AdminCheckOptions) {
  const base = opts.jellyfinUrl.replace(/\/+$/, '')
  // administrator ids; only yes answers are kept
  const cache = createTokenCache<string>(CACHE_MAX, opts.now ?? Date.now)

  return async function checkAdmin(authorization: string | undefined | null): Promise<AdminCheckResult> {
    const token = tokenFromAuthorization(authorization)
    if (!token) return { ok: false, reason: 'unauthorized' }
    const hit = cache.get(token)
    if (hit) return { ok: true, userId: hit }
    const r = await readJellyfinUser(base, token, 'Me', opts)
    if (!r.ok) return { ok: false, reason: refusalReason(r.status) }
    // only a plain true is an administrator here: anything missing or odd has no power (qcPopup/userCheck.ts reads
    // IsAdministrator the other way round, on purpose)
    if (!r.id || r.user.Policy?.IsAdministrator !== true || r.user.Policy?.IsDisabled === true) return { ok: false, reason: 'forbidden' }
    cache.set(token, r.id)
    return { ok: true, userId: r.id }
  }
}

export type AdminCheck = ReturnType<typeof createAdminCheck>
