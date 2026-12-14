// /wh-api/seerr-access/admin/person: the "Can request content" switch on a person's admin page; what they can do in Seerr now, and taking request access away, recorded with who did it and when (turning it on is POST /admin/grant).
import { Hono, type Context } from 'hono'
import { jsonAnswers } from '../apiKit.ts'
import type { JsonStore } from '../dataStore.ts'
import type { SignupEvents } from '../signup/events.ts'
import { createRateLimiter } from '../signup/rateLimit.ts'
import { newAskId, sweep, type AccessData } from './accessStore.ts'
import type { SeerrConnectionCheck } from './connection.ts'
import { GrantError } from './grantAccess.ts'
import type { JellyfinPersonCheck, PersonAccessService } from './personAccess.ts'

/**
 * Mounted inside the admin routes, after their checks (same origin, body limit, IsAdministrator === true), which set
 * `adminId`. Every read of Seerr is fresh; nothing here reads or writes anything but the person's own permissions.
 */
export interface PersonRoutesOptions {
  person: PersonAccessService
  jellyfinPerson: JellyfinPersonCheck
  store: JsonStore<AccessData>
  connection: SeerrConnectionCheck
  events: SignupEvents
  now?: () => number
}

const statusOf = (code: string) => (code === 'unreachable' || code === 'unknown' ? 502 : code === 'user_gone' ? 410 : code === 'unauthorized' ? 401 : code === 'forbidden' ? 403 : code === 'invalid' ? 400 : 409)

export function createPersonRoutes(o: PersonRoutesOptions) {
  const now = o.now ?? Date.now
  const writeLimit = createRateLimiter([{ limit: 60, windowMs: 60_000 }], now)
  const app = new Hono<{ Variables: { adminId: string } }>()

  const { answer, refuse } = jsonAnswers('no-store')
  // fail closed (security review 16, P1): only ever behind the admin routes' check, which sets adminId
  app.use('*', async (c, next) => {
    if (!c.get('adminId')) return refuse(c, 403, 'forbidden', 'Administrators only')
    await next()
  })

  /** The person's Jellyfin id as Seerr stores it: 32 lowercase hex, or nothing. */
  const idOf = (raw: string) => {
    const k = raw.replace(/-/g, '').toLowerCase()
    return /^[0-9a-f]{32}$/.test(k) ? k : null
  }
  /** Seerr must be connected and safe to act on; otherwise the connection's own state is the answer. */
  async function blocked(c: Context) {
    const state = (await o.connection.current()).state
    return state === 'ok' ? null : refuse(c, statusOf(state), state, 'Seerr cannot be asked from here right now')
  }
  const failed = (c: Context, e: unknown) => {
    if (e instanceof GrantError) return refuse(c, statusOf(e.code), e.code, e.message)
    throw e
  }

  app.get('/:jellyfinUserId', async (c) => {
    const id = idOf(c.req.param('jellyfinUserId'))
    if (!id) return refuse(c, 400, 'invalid', 'Not a Jellyfin user id')
    const stop = await blocked(c)
    if (stop) return stop
    try {
      return answer(c, 200, await o.person.status(id, c.req.header('authorization')))
    } catch (e) {
      return failed(c, e)
    }
  })

  app.post('/:jellyfinUserId/revoke', async (c) => {
    const lim = writeLimit.hit(c.get('adminId'))
    if (!lim.ok) return refuse(c, 429, 'rate_limited', 'Too many requests', lim.retryAfterS)
    const id = idOf(c.req.param('jellyfinUserId'))
    if (!id) return refuse(c, 400, 'invalid', 'Not a Jellyfin user id')
    const stop = await blocked(c)
    if (stop) return stop
    try {
      const { access, changed } = await o.person.revoke(id)
      if (changed) {
        // the name for the list; a person gone from Jellyfin is still revoked in Seerr
        const name = await o.jellyfinPerson(id, c.req.header('authorization')).then(
          (p) => p.name,
          () => '',
        )
        const at = new Date(now()).toISOString()
        await o.store.mutate((d) => {
          sweep(d, now())
          // a waiting ask of theirs is answered by the same decision (security review 16, P3)
          for (const a of d.asks)
            if (a.jellyfinUserId === id && a.state === 'waiting') Object.assign(a, { state: 'declined', decidedAt: at, decidedBy: c.get('adminId'), declineReason: null, granted: null })
          d.asks.push({ id: newAskId(), jellyfinUserId: id, name, reason: 'revoked', note: null, state: 'declined', createdAt: at, decidedAt: at, decidedBy: c.get('adminId'), declineReason: null, granted: null })
        })
        o.events.poke()
      }
      return answer(c, 200, access)
    } catch (e) {
      return failed(c, e)
    }
  })

  return app
}
