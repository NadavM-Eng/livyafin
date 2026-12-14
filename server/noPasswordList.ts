// Accounts left without a password (DATA_DIR/no-password.json): Jellyfin 12 no longer says which accounts have one, so the sign-up and reset finish puts the person here before it empties theirs; Request content refuses them until an administrator takes them off.
import { Hono } from 'hono'
import type { NoPasswordMark } from '../src/api/seerrAccess/types.ts'
import type { AdminCheck } from './adminCheck.ts'
import { adminGate, jsonApi, refuseSignedIn, SIGNED_IN_WORDS } from './apiKit.ts'
import { openJsonStore } from './dataStore.ts'
import type { UserCheck } from './qcPopup/userCheck.ts'
import { signedIn } from './signedIn.ts'
import { createRateLimiter } from './signup/rateLimit.ts'

/**
 * Design: docs/spec/auth/seerr-no-sign-in-plan.md 4c; security review 17. Kept apart from Request content's own
 * routes (security review 17, M1): it runs whenever sign-up or Request content is configured, so a person who finishes
 * without a password is listed even before Request content is switched on, or while its Seerr key does not work.
 * Same addresses as before, under /wh-api/seerr-access.
 */
export const NO_PASSWORD_MOUNT = '/wh-api/seerr-access/no-password'
export const NO_PASSWORD_ADMIN_MOUNT = '/wh-api/seerr-access/admin/no-password'

const MAX_MARKS = 10_000
const ID_RE = /^[0-9a-f]{32}$/

interface NoPasswordData {
  marks: NoPasswordMark[]
}

/** Keeps well-formed marks only, one per person. */
export function reviveNoPassword(raw: unknown): NoPasswordData {
  const list = Array.isArray((raw as { marks?: unknown } | null)?.marks) ? (raw as { marks: unknown[] }).marks : []
  const marks: NoPasswordMark[] = []
  for (const x of list) {
    const m = (x ?? {}) as Record<string, unknown>
    const id = typeof m.jellyfinUserId === 'string' ? m.jellyfinUserId : ''
    const at = typeof m.at === 'string' ? m.at : ''
    if (!ID_RE.test(id) || !at || marks.some((n) => n.jellyfinUserId === id)) continue
    marks.push({ jellyfinUserId: id, name: typeof m.name === 'string' ? m.name : '', at })
  }
  return { marks }
}

export interface NoPasswordListOptions {
  dataDir: string
  cfg: { trustProxy: boolean }
  checkUser: UserCheck
  checkAdmin: AdminCheck
  now?: () => number
}

export function createNoPasswordList(opts: NoPasswordListOptions) {
  const now = opts.now ?? Date.now
  const store = openJsonStore<NoPasswordData>({ dir: opts.dataDir, name: 'no-password.json', init: () => ({ marks: [] }), revive: reviveNoPassword })
  // tokens Jellyfin does not know, per address (/64), as the other routes; a few marks per person a day
  const authFails = createRateLimiter([{ limit: 20, windowMs: 60_000 }], now)
  const marksPerPerson = createRateLimiter([{ limit: 10, windowMs: 24 * 60 * 60_000 }], now)

  const api = { cfg: opts.cfg, bodyMax: 1024, tooLarge: { code: 'invalid', message: 'Too large' }, cache: 'no-store' } as const

  /** The person themselves, just before their sign-up or reset finish empties their password. It only restricts. */
  const viewer = new Hono()
  const { refuse } = jsonApi(viewer, api)
  viewer.post('/', async (c) => {
    const w = await signedIn(c, { cfg: opts.cfg, checkUser: opts.checkUser, authFails, fresh: true })
    if (!w.ok) return refuseSignedIn(c, w, refuse, SIGNED_IN_WORDS, 'unknown')
    const r = w.person
    const lim = marksPerPerson.hit(r.userId)
    if (!lim.ok) return refuse(c, 429, 'rate_limited', 'Too many requests', lim.retryAfterS)
    const ok = await store.mutate((d) => {
      if (d.marks.some((m) => m.jellyfinUserId === r.userId)) return true
      if (d.marks.length >= MAX_MARKS) return false
      d.marks.push({ jellyfinUserId: r.userId, name: r.name.slice(0, 120), at: new Date(now()).toISOString() })
      return true
    })
    if (!ok) return refuse(c, 409, 'too_many', 'The list is full')
    return c.body(null, 204)
  })
  viewer.all('*', (c) => refuse(c, 404, 'not_found', 'No such route'))

  /** Administrators: who is on the list, and taking someone off once they know the person has a password now. */
  const admin = new Hono()
  jsonApi(admin, api)
  admin.use('*', adminGate({ checkAdmin: opts.checkAdmin, refuse, unavailable: { code: 'unknown', message: 'Jellyfin did not answer' }, denied: 'Administrators only' }))
  admin.get('/', (c) => c.json([...store.read().marks].sort((a, b) => b.at.localeCompare(a.at))))
  admin.delete('/:id', async (c) => {
    const id = c.req.param('id')
    if (!ID_RE.test(id)) return refuse(c, 400, 'invalid', 'Not a Jellyfin user id')
    const removed = await store.mutate((d) => {
      const before = d.marks.length
      d.marks = d.marks.filter((m) => m.jellyfinUserId !== id)
      return d.marks.length !== before
    })
    if (!removed) return refuse(c, 404, 'not_found', 'Not on the list')
    return c.body(null, 204)
  })
  admin.all('*', (c) => refuse(c, 404, 'not_found', 'No such route'))

  return {
    viewer,
    admin,
    /** On the list (Request content refuses them). */
    has: (jellyfinUserId: string) => store.read().marks.some((m) => m.jellyfinUserId === jellyfinUserId),
  }
}

export type NoPasswordList = ReturnType<typeof createNoPasswordList>
