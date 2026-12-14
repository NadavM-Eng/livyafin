// The /wh-api/qc routes ("Someone wants to sign in as you"): a new device announces a Quick Connect for a person, that person's open pages ask what waits for them and say how it ended, and the owner sees Not me answers and dropped announcements. Memory only.
import { randomUUID } from 'node:crypto'
import { Hono, type Context } from 'hono'
import {
  QC_REQUEST_TTL_MS,
  QC_SETTLE_HOWS,
  type QcActivityEntry,
  type QcDevice,
  type QcDropReason,
  type QcPendingAnswer,
  type QcSettleHow,
} from '../../src/api/qcPopup/types.ts'
import type { AdminCheck } from '../adminCheck.ts'
import { adminGate, jsonApi, refuseSignedIn } from '../apiKit.ts'
import type { ServerConfig } from '../config.ts'
import { clientAddress } from '../requestInfo.ts'
import { readJsonObject } from '../jsonBody.ts'
import { signedIn } from '../signedIn.ts'
import { hasControlChars } from '../text.ts'
import { createRateLimiter, limitKey } from '../signup/rateLimit.ts'
import { deviceFromUserAgent, isPrivateAddress, qcNameKey, sameHome } from './match.ts'
import type { UserCheck } from './userCheck.ts'

/** Design: docs/spec/auth/quick-connect-popup-plan.md, with security review 4 (Q1 to Q10). */
export const QC_MOUNT = '/wh-api/qc'

/** What a page hears when the sign-in check refuses it (here and in qrRoutes.ts). */
export const QC_REFUSALS = {
  rate_limited: 'Too many requests: try again later',
  unauthorized: 'Sign in first',
  forbidden: 'Not for this account',
  unavailable: 'The server could not check who you are',
} as const
const BODY_MAX = 1024
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
/** How long other pages hear that a request was approved or refused elsewhere. */
const SETTLED_MS = MIN

export interface QcPopupRouteDeps {
  cfg: Pick<ServerConfig, 'trustProxy'>
  checkUser: UserCheck
  checkAdmin: AdminCheck
  now?: () => number
  /** Tests make them small. */
  limits?: Partial<{ perAddress: number; perPerson: number; authFails: number; pendingMax: number; notMeMax: number; droppedMax: number }>
}

/** Who an announcement is for: an id (a circle was pressed) or a typed name, as the key it is matched under (Q4). */
type Target = { userId?: string; name?: string; key: string }
type Pending = { id: string; target: Target; device: QcDevice; address: string; addressKey: string; askedAt: number; expiresAt: number }
type Settled = { id: string; target: Target; how: QcSettleHow; at: number }
type Person = { userId: string; name: string }

const personKeys = (me: Person) => [`id:${me.userId}`, `name:${qcNameKey(me.name)}`]

function targetOf(b: Record<string, unknown> | null): Target | null {
  if (!b) return null
  const hasId = b.userId !== undefined
  if (hasId === (b.name !== undefined)) return null
  if (hasId) {
    const id = typeof b.userId === 'string' ? b.userId.replace(/-/g, '').toLowerCase() : ''
    return /^[0-9a-f]{32}$/.test(id) ? { userId: id, key: `id:${id}` } : null
  }
  const name = b.name
  if (typeof name !== 'string' || !name || [...name].length > 64) return null
  // control characters never make a Jellyfin name
  if (hasControlChars(name)) return null
  return { name, key: `name:${qcNameKey(name)}` }
}

export function createQcPopupRoutes(deps: QcPopupRouteDeps): Hono {
  const now = deps.now ?? Date.now
  const L = deps.limits ?? {}
  const pendingMax = L.pendingMax ?? 500
  // two lists with caps of their own: a flood of dropped announcements cannot push out the Not me answers (security review 7)
  const notMeMax = L.notMeMax ?? 100
  const droppedMax = L.droppedMax ?? 200
  // per asking address (an IPv6 address by its /64): 5 announcements an hour; per person: 3 pop-ups an hour
  const addressLimit = createRateLimiter([{ limit: L.perAddress ?? 5, windowMs: HOUR }], now)
  const personLimit = createRateLimiter([{ limit: L.perPerson ?? 3, windowMs: HOUR }], now)
  // Q7: tokens Jellyfin did not know, per /64; past it the poll is refused without asking Jellyfin
  const authFails = createRateLimiter([{ limit: L.authFails ?? 20, windowMs: MIN }], now)

  const pending = new Map<string, Pending>()
  let settled: Settled[] = []
  /** `${addressKey}|${person key}` -> until: after Not me, that address gets nothing through for that person for an hour. */
  const cooldown = new Map<string, number>()
  /** person key -> until: two Not me answers in a day pause the person's pop-ups for a day (Q10). */
  const paused = new Map<string, number>()
  const notMeTimes = new Map<string, number[]>()
  /** The owner's lists, newest last; in memory only, never an address (security review 4, open question 2). */
  const notMeList: QcActivityEntry[] = []
  const droppedList: QcActivityEntry[] = []

  const sweep = (t: number) => {
    for (const [id, p] of pending) if (p.expiresAt <= t) pending.delete(id)
    settled = settled.filter((s) => s.at > t - SETTLED_MS).slice(-pendingMax)
    for (const m of [cooldown, paused]) if (m.size > 1000) for (const [k, until] of m) if (until <= t) m.delete(k)
  }
  // recording order, to keep newest first among entries of the same millisecond
  const order = new WeakMap<QcActivityEntry, number>()
  let recorded = 0
  const record = (e: QcActivityEntry) => {
    order.set(e, ++recorded)
    const [list, max] = e.what === 'notme' ? [notMeList, notMeMax] : [droppedList, droppedMax]
    list.push(e)
    if (list.length > max) list.splice(0, list.length - max)
  }

  const app = new Hono()
  // Q6 (same origin): no other website can make its visitors' browsers announce (fresh addresses past the per-address limit)
  const { refuse } = jsonApi(app, { cfg: deps.cfg, bodyMax: BODY_MAX, tooLarge: { code: 'too_large', message: 'Request too large' }, cache: 'no-store', errors: { log: 'qc' } })

  /** The person behind the page's own Jellyfin token (Q7). */
  async function who(c: Context): Promise<{ me: Person & { isAdmin: boolean; shared: boolean } } | { refuse: Response }> {
    const w = await signedIn(c, { cfg: deps.cfg, checkUser: deps.checkUser, authFails })
    return w.ok ? { me: w.person } : { refuse: refuseSignedIn(c, w, refuse, QC_REFUSALS) }
  }

  /**
   * A new device starts Quick Connect for a person. It says only who (Q1, Q3); the label comes from its User-Agent.
   * Whatever happens it hears the same 202 and nothing more, and this path never asks Jellyfin anything, so neither the
   * answer nor its timing tells whether a name exists or anyone saw it.
   */
  app.post('/announce', async (c) => {
    const target = targetOf(await readJsonObject(c))
    if (!target) return c.json({ code: 'invalid', message: 'Send a userId or a name' }, 400)
    const accepted = () => c.json({}, 202)
    const address = clientAddress(c, deps.cfg)
    const addressKey = limitKey(address)
    // Q9: the per-address limit first; announcements past it use up nothing else and are not listed
    if (!addressLimit.hit(addressKey).ok) return accepted()
    const t = now()
    sweep(t)
    const device = deviceFromUserAgent(c.req.header('user-agent'))
    const drop = (why: QcDropReason) => {
      record({ at: t, what: 'dropped', why, person: target.userId ? { userId: target.userId } : { name: target.name }, device, home: isPrivateAddress(address) })
      return accepted()
    }
    if ((paused.get(target.key) ?? 0) > t) return drop('paused')
    if ((cooldown.get(`${addressKey}|${target.key}`) ?? 0) > t) return drop('cooldown')
    const open = [...pending.values()].find((p) => p.target.key === target.key)
    if (open) {
      // the same device asking again (a new code): its pop-up stays, and lives as long as the new code
      if (open.addressKey === addressKey) {
        open.expiresAt = t + QC_REQUEST_TTL_MS
        return accepted()
      }
      // one at a time per person: a stranger cannot replace a waiting request, nor add a second
      return drop('busy')
    }
    if (!personLimit.blocked(target.key).ok) return drop('person_limit')
    if (pending.size >= pendingMax) return drop('full')
    personLimit.hit(target.key)
    const id = randomUUID()
    pending.set(id, { id, target, device, address, addressKey, askedAt: t, expiresAt: t + QC_REQUEST_TTL_MS })
    return accepted()
  })

  /**
   * A signed-in page asks what waits for its person. Administrators never get any (Q2), nor do shared accounts
   * (security review 15, J7): the pop-up is safe because the person who sees it knows they did not ask, and on a
   * shared account nobody can know that.
   */
  app.get('/pending', async (c) => {
    const w = await who(c)
    if ('refuse' in w) return w.refuse
    if (w.me.isAdmin) return c.json({ requests: [], settled: [], pausedUntil: null, off: 'admin' } satisfies QcPendingAnswer)
    if (w.me.shared) return c.json({ requests: [], settled: [], pausedUntil: null, off: 'shared' } satisfies QcPendingAnswer)
    const t = now()
    sweep(t)
    const keys = personKeys(w.me)
    const viewer = clientAddress(c, deps.cfg)
    const until = Math.max(...keys.map((k) => paused.get(k) ?? 0))
    const answer: QcPendingAnswer = {
      requests: [...pending.values()]
        .filter((p) => keys.includes(p.target.key))
        .sort((a, b) => a.askedAt - b.askedAt)
        .map((p) => ({ id: p.id, device: p.device, askedAt: p.askedAt, expiresAt: p.expiresAt, home: sameHome(p.address, viewer) })),
      settled: settled.filter((s) => keys.includes(s.target.key)).map(({ id, how, at }) => ({ id, how, at })),
      pausedUntil: until > t ? until : null,
    }
    return c.json(answer)
  })

  /**
   * The page says how a request ended: approved (the page itself called Jellyfin's Authorize with its own token and
   * its own user id), or Not me. Only the person it was for can end it.
   */
  app.post('/pending/:id', async (c) => {
    const w = await who(c)
    if ('refuse' in w) return w.refuse
    if (w.me.isAdmin || w.me.shared) return c.json({ code: 'forbidden', message: 'Not for this account' }, 403)
    const how = (await readJsonObject(c))?.how
    if (!(QC_SETTLE_HOWS as readonly unknown[]).includes(how)) return c.json({ code: 'invalid', message: 'Send how: approved or notme' }, 400)
    const t = now()
    sweep(t)
    const keys = personKeys(w.me)
    const p = pending.get(c.req.param('id'))
    if (!p || !keys.includes(p.target.key)) return c.json({ code: 'not_found', message: 'No such request' }, 404)
    pending.delete(p.id)
    settled.push({ id: p.id, target: p.target, how: how as QcSettleHow, at: t })
    if (how === 'notme') {
      for (const k of keys) cooldown.set(`${p.addressKey}|${k}`, t + HOUR)
      record({ at: t, what: 'notme', person: { userId: w.me.userId, name: w.me.name }, device: p.device, home: isPrivateAddress(p.address) })
      const times = [...(notMeTimes.get(w.me.userId) ?? []).filter((x) => x > t - DAY), t]
      notMeTimes.set(w.me.userId, times)
      if (times.length >= 2) {
        for (const k of keys) paused.set(k, t + DAY)
        notMeTimes.delete(w.me.userId)
        // anything else waiting for this person goes quietly
        for (const q of [...pending.values()]) if (keys.includes(q.target.key)) pending.delete(q.id)
      }
    }
    const until = Math.max(...keys.map((k) => paused.get(k) ?? 0))
    return c.json({ pausedUntil: until > t ? until : null })
  })

  /** The owner's list: Not me answers and announcements dropped in silence, newest first (behind the admin check). */
  const admins = adminGate({ checkAdmin: deps.checkAdmin, refuse, unavailable: { code: 'unavailable', message: 'Administrators only' }, denied: 'Administrators only' })
  app.get('/activity', admins, (c) => c.json({ entries: [...notMeList, ...droppedList].sort((a, b) => b.at - a.at || (order.get(b) ?? 0) - (order.get(a) ?? 0)) }))

  return app
}
