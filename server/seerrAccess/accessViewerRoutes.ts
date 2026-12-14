// /wh-api/seerr-access (viewer side): a signed-in person asks for access to Request content, sees their ask, or withdraws it; the reason (no Seerr account, or no request permission) is decided here, never by the browser.
import { Hono, type Context } from 'hono'
import { jsonApi, refuseSignedIn, SIGNED_IN_WORDS } from '../apiKit.ts'
import type { MyAccess, SeerrConnectionState } from '../../src/api/seerrAccess/types.ts'
import type { JsonStore } from '../dataStore.ts'
import type { UserCheckResult } from '../qcPopup/userCheck.ts'
import { clientAddress } from '../requestInfo.ts'
import { createRateLimiter, limitKey } from '../signup/rateLimit.ts'
import { readJsonObject } from '../jsonBody.ts'
import { signedIn } from '../signedIn.ts'
import { cleanNote, latestOf, MAX_WAITING, myAccessOf, newAskId, NONE, sweep, type AccessData } from './accessStore.ts'
import { SeerrUnavailable, type SeerrClient } from './seerrClient.ts'
import type { UserDirectory } from './userDirectory.ts'
import { viewerActor } from './viewerActor.ts'
import { canRequest } from './viewerRules.ts'

/** Design: docs/spec/auth/seerr-no-sign-in-plan.md 4; security review 9 (M4, S4, the low items). Never acts as Seerr's owner. */
export const SEERR_ACCESS_MOUNT = '/wh-api/seerr-access'

export interface AccessViewerOptions {
  cfg: { trustProxy: boolean }
  checkUser: (authorization: string | undefined, o?: { fresh?: boolean }) => Promise<UserCheckResult>
  store: JsonStore<AccessData>
  directory: Pick<UserDirectory, 'match'>
  client: SeerrClient
  connectionState: () => Promise<SeerrConnectionState>
  /** After a change: wakes the admin panel's live stream. */
  poke: () => void
  /** On the list of accounts left without a password (server/noPasswordList.ts). */
  noPassword: (jellyfinUserId: string) => boolean
  now?: () => number
}

export function createAccessViewerRoutes(opts: AccessViewerOptions) {
  const now = opts.now ?? Date.now
  const perAddress = createRateLimiter([{ limit: 30, windowMs: 60 * 60_000 }], now)
  // "a few asks per person a day" (security review 9)
  const asksPerPerson = createRateLimiter([{ limit: 5, windowMs: 24 * 60 * 60_000 }], now)
  const reads = createRateLimiter([{ limit: 60, windowMs: 60_000 }], now)
  // /mine, before anything is asked of Jellyfin: per address, as the other routes
  const mineByAddress = createRateLimiter([{ limit: 120, windowMs: 60_000 }], now)
  // tokens Jellyfin does not know, per address (/64): the same rule as the QR and settings routes
  const authFails = createRateLimiter([{ limit: 20, windowMs: 60_000 }], now)
  const app = new Hono()

  const { answer, refuse } = jsonApi(app, { cfg: opts.cfg, bodyMax: 4096, tooLarge: { code: 'invalid', message: 'Too large' }, cache: 'private' })

  /** The person, checked against Jellyfin (fresh for writes); a shared account is refused (M4, review 14 J1). */
  async function who(c: Context, fresh: boolean) {
    const w = await signedIn(c, { cfg: opts.cfg, checkUser: opts.checkUser, authFails, fresh })
    if (!w.ok) return { error: refuseSignedIn(c, w, refuse, SIGNED_IN_WORDS, 'unknown') }
    const r = w.person
    if (r.shared) {
      // a cached "shared" may be a minute old (a password set or the switch turned on just now): ask Jellyfin fresh before refusing
      if (!fresh) {
        const f = await opts.checkUser(c.req.header('authorization'), { fresh: true })
        if (f.ok && !f.shared) return { user: f }
      }
      return { error: refuse(c, 403, 'not_eligible', 'This account cannot ask for access') }
    }
    if (opts.noPassword(r.userId)) return { error: refuse(c, 403, 'not_eligible', 'This account has no password') }
    return { user: r }
  }


  const mineAddressLimit = (c: Context) => {
    const a = mineByAddress.hit(limitKey(clientAddress(c, opts.cfg)))
    return a.ok ? null : refuse(c, 429, 'rate_limited', 'Too many requests', a.retryAfterS)
  }

  app.get('/mine', async (c) => {
    const limited = mineAddressLimit(c)
    if (limited) return limited
    const w = await who(c, false)
    if (w.error) return w.error
    const lim = reads.hit(w.user.userId)
    if (!lim.ok) return refuse(c, 429, 'rate_limited', 'Too many requests', lim.retryAfterS)
    return answer(c, 200, myAccessOf(latestOf(opts.store.read(), w.user.userId)))
  })

  app.delete('/mine', async (c) => {
    const limited = mineAddressLimit(c)
    if (limited) return limited
    const w = await who(c, true)
    if (w.error) return w.error
    const out = await opts.store.mutate((d): MyAccess => {
      sweep(d, now())
      const a = latestOf(d, w.user.userId)
      if (a?.state === 'waiting') d.asks = d.asks.filter((x) => x !== a)
      return myAccessOf(latestOf(d, w.user.userId))
    })
    opts.poke()
    return answer(c, 200, out)
  })

  app.post('/ask', async (c) => {
    const w = await who(c, true)
    if (w.error) return w.error
    const user = w.user
    const addr = perAddress.hit(limitKey(clientAddress(c, opts.cfg)))
    if (!addr.ok) return refuse(c, 429, 'rate_limited', 'Too many requests', addr.retryAfterS)
    const body = await readJsonObject(c, { empty: {} })
    if (!body) return refuse(c, 400, 'invalid', 'Send JSON')
    const note = cleanNote(body.note)
    if (note === false) return refuse(c, 400, 'invalid', 'The note is too long')

    // already waiting: the same ask, nothing counted
    const before = latestOf(opts.store.read(), user.userId)
    if (before?.state === 'waiting') return answer(c, 200, myAccessOf(before))

    // why they cannot request, decided here from Seerr
    let reason: 'no_account' | 'no_permission'
    try {
      const state = await opts.connectionState()
      if (state === 'not_configured') return refuse(c, 409, 'not_configured', 'Request content is not set up')
      if (state !== 'ok' && state !== 'csrf_on') return refuse(c, 502, 'unreachable', 'Request content is not available right now')
      const m = await opts.directory.match(user.userId)
      if (m.kind === 'many') return refuse(c, 409, 'account_conflict', 'More than one request account')
      if (m.kind === 'none') reason = 'no_account'
      else {
        const actor = viewerActor(m.match)
        const me = await opts.client.call(actor, '/auth/me')
        const p = (me.data ?? {}) as { id?: unknown; permissions?: unknown }
        if (me.status !== 200 || p.id !== m.match.seerrUserId || !Number.isSafeInteger(p.permissions)) return refuse(c, 502, 'unreachable', 'Request content is not available right now')
        // able to request already: nothing to ask for, nothing stored
        if (canRequest(p.permissions as number)) return answer(c, 200, { ...NONE, state: 'approved', at: new Date(now()).toISOString() } satisfies MyAccess)
        reason = 'no_permission'
      }
    } catch (e) {
      if (e instanceof SeerrUnavailable) return refuse(c, 502, 'unreachable', 'Request content is not available right now')
      throw e
    }

    const limit = asksPerPerson.blocked(user.userId)
    if (!limit.ok) return refuse(c, 429, 'rate_limited', 'Too many asks today', limit.retryAfterS)

    const result = await opts.store.mutate((d): MyAccess | { error: 'too_soon' | 'too_many' } => {
      sweep(d, now())
      const last = latestOf(d, user.userId)
      if (last?.state === 'waiting') return myAccessOf(last)
      const mine = myAccessOf(last)
      if (mine.canAskAgainAt && Date.parse(mine.canAskAgainAt) > now()) return { error: 'too_soon' }
      if (d.asks.filter((a) => a.state === 'waiting').length >= MAX_WAITING) return { error: 'too_many' }
      const ask = {
        id: newAskId(),
        jellyfinUserId: user.userId,
        name: user.name.slice(0, 120),
        reason,
        note,
        state: 'waiting' as const,
        createdAt: new Date(now()).toISOString(),
        decidedAt: null,
        decidedBy: null,
        declineReason: null,
        granted: null,
      }
      d.asks.push(ask)
      return myAccessOf(ask)
    })
    if ('error' in result) {
      return result.error === 'too_soon' ? refuse(c, 409, 'too_soon', 'You can ask again later') : refuse(c, 409, 'too_many', 'Too many people are waiting')
    }
    asksPerPerson.hit(user.userId)
    opts.poke()
    return answer(c, 200, result)
  })

  app.all('*', (c) => refuse(c, 404, 'not_found', 'No such route'))
  return app
}
