// /wh-api/seerr/*: Request content for a signed-in viewer without a Seerr sign-in; our server checks their Jellyfin token, finds their own Seerr account, and asks Seerr as that account, only what the allowlist names.
import { Hono } from 'hono'
import type { SeerrConnectionState } from '../../src/api/seerrAccess/types.ts'
import { jsonApi, refuseSignedIn, SIGNED_IN_WORDS } from '../apiKit.ts'
import type { UserCheckResult } from '../qcPopup/userCheck.ts'
import { clientAddress } from '../requestInfo.ts'
import { createRateLimiter, limitKey } from '../signup/rateLimit.ts'
import { readJsonObject } from '../jsonBody.ts'
import { signedIn } from '../signedIn.ts'
import type { SeerrActor } from './actor.ts'
import { SeerrUnavailable, type SeerrClient } from './seerrClient.ts'
import type { UserDirectory } from './userDirectory.ts'
import { viewerActor } from './viewerActor.ts'
import { buildCreateBody, buildQuery, findRule, hasPerm, isAdvanced, PERM, scrubUsers } from './viewerRules.ts'

/**
 * Design: docs/spec/auth/seerr-no-sign-in-plan.md 2; security review 9 (M1 to M6, S1, S4, the low items). This module
 * never acts as Seerr's owner: it does not import ownerActor.ts (a test checks).
 */
export const SEERR_VIEWER_MOUNT = '/wh-api/seerr'

export interface ViewerRoutesOptions {
  cfg: { trustProxy: boolean }
  checkUser: (authorization: string | undefined, o?: { fresh?: boolean }) => Promise<UserCheckResult>
  client: SeerrClient
  directory: Pick<UserDirectory, 'match'>
  /** The connection check's state (checked again when it is a few minutes old). */
  connectionState: () => Promise<SeerrConnectionState>
  /** On our list of accounts left without a password (accessStore.ts). */
  noPassword: (jellyfinUserId: string) => boolean
  now?: () => number
  maxBodyBytes?: number
}

type Viewer = { jellyfinUserId: string; actor: SeerrActor; seerrUserId: number }

const WRITE = new Set(['POST', 'DELETE'])

export function createSeerrViewerRoutes(opts: ViewerRoutesOptions) {
  const now = opts.now ?? Date.now
  const maxBody = opts.maxBodyBytes ?? 64 * 1024
  const perAddress = createRateLimiter([{ limit: 300, windowMs: 60_000 }], now)
  const perViewer = createRateLimiter([{ limit: 120, windowMs: 60_000 }], now)
  const writesPerViewer = createRateLimiter([{ limit: 30, windowMs: 60_000 }], now)
  // tokens Jellyfin does not know, per address (/64): the same rule as the QR and settings routes
  const authFails = createRateLimiter([{ limit: 20, windowMs: 60_000 }], now)
  // the viewer's Seerr permissions, kept briefly for reads; writes read them fresh
  const perms = new Map<number, { value: number; until: number }>()

  const app = new Hono()

  // nosniff on every answer comes from the app's security headers (server/security.ts)
  const { answer, refuse } = jsonApi(app, { cfg: opts.cfg, bodyMax: maxBody, tooLarge: { code: 'too_large', message: 'Too large' }, cache: 'private' })

  async function permissionsOf(v: Viewer, fresh: boolean): Promise<number | null> {
    const hit = perms.get(v.seerrUserId)
    if (!fresh && hit && hit.until > now()) return hit.value
    const me = await opts.client.call(v.actor, '/auth/me')
    const p = (me.data as { id?: unknown; permissions?: unknown } | null) ?? {}
    // the answer must be the account we named (S3, again per call that decides something)
    if (me.status !== 200 || p.id !== v.seerrUserId || !Number.isSafeInteger(p.permissions)) return null
    if (perms.size > 2000) perms.clear()
    perms.set(v.seerrUserId, { value: p.permissions as number, until: now() + 30_000 })
    return p.permissions as number
  }

  /** The stored request, read as the viewer, with whose it is and its state (M5: a 200 alone is no proof). */
  async function storedRequest(v: Viewer, id: number) {
    const r = await opts.client.call(v.actor, `/request/${id}`)
    if (r.status !== 200) return { status: r.status, data: r.data, request: null }
    const d = (r.data ?? {}) as { type?: unknown; status?: unknown; requestedBy?: { id?: unknown } }
    const type: 'movie' | 'tv' | null = d.type === 'movie' ? 'movie' : d.type === 'tv' ? 'tv' : null
    if (!type || typeof d.requestedBy?.id !== 'number' || typeof d.status !== 'number') return { status: 502, data: null, request: null }
    return { status: 200, data: null, request: { ownerId: d.requestedBy.id } }
  }


  app.all('*', async (c) => {
    const method = c.req.method
    const url = new URL(c.req.url)
    const path = url.pathname.slice(SEERR_VIEWER_MOUNT.length) || '/'
    const found = findRule(method, path)
    if (!found) return refuse(c, 404, 'not_found', 'Not available here')
    const query = buildQuery(found.rule, url.searchParams)
    if (!query) return refuse(c, 400, 'invalid', 'Unexpected query')

    const address = limitKey(clientAddress(c, opts.cfg))
    const a = perAddress.hit(address)
    if (!a.ok) return refuse(c, 429, 'rate_limited', 'Too many requests', a.retryAfterS)

    const isWrite = WRITE.has(method)
    // S4: a write asks Jellyfin now, past the cache
    const w = await signedIn(c, { cfg: opts.cfg, checkUser: opts.checkUser, authFails, fresh: isWrite })
    if (!w.ok) return refuseSignedIn(c, w, refuse, SIGNED_IN_WORDS)
    const who = w.person
    // M4 / J1: a shared account (no password, or the administrator's switch off) never acts in Seerr. The code keeps its
    // old name, `no_password`, which the app already understands.
    // Jellyfin 12 says nothing about passwords: our own list says who was left without one
    if (opts.noPassword(who.userId)) return refuse(c, 403, 'no_password', 'This account cannot request content')
    if (who.shared) {
      // a cached "shared" may be a minute old (a password set or the switch turned on just now): ask Jellyfin fresh before refusing
      const f = isWrite ? who : await opts.checkUser(c.req.header('authorization'), { fresh: true })
      if (!f.ok || f.shared) return refuse(c, 403, 'no_password', 'This account cannot request content')
    }
    const lim = perViewer.hit(who.userId)
    const wlim = isWrite ? writesPerViewer.hit(who.userId) : { ok: true as const }
    if (!lim.ok || !wlim.ok) return refuse(c, 429, 'rate_limited', 'Too many requests', !lim.ok ? lim.retryAfterS : !wlim.ok ? wlim.retryAfterS : 1)

    let body: Record<string, unknown> | null = null
    if (isWrite && method !== 'DELETE') {
      body = await readJsonObject(c)
      if (!body) return refuse(c, 400, 'invalid', 'Send JSON')
    }

    try {
      const state = await opts.connectionState()
      if (state === 'not_configured') return refuse(c, 503, 'not_configured', 'Request content is not set up')
      if (state === 'csrf_on' && isWrite) return refuse(c, 409, 'csrf_on', "Seerr's CSRF protection is on")
      if (state !== 'ok' && state !== 'csrf_on') return refuse(c, 503, 'seerr_unavailable', 'Request content is not available right now')

      const m = await opts.directory.match(who.userId)
      if (m.kind === 'none') return refuse(c, 403, 'no_seerr_account', 'No request account yet')
      if (m.kind === 'many') return refuse(c, 409, 'account_conflict', 'More than one request account')
      const v: Viewer = { jellyfinUserId: who.userId, actor: viewerActor(m.match), seerrUserId: m.match.seerrUserId }

      let sendBody: Record<string, unknown> | undefined
      const kind = found.rule.kind
      if (kind === 'own_quota' && found.id !== v.seerrUserId) return refuse(c, 403, 'forbidden', 'Only your own')
      if (kind === 'service' || kind === 'request_create' || kind === 'request_delete') {
        const p = await permissionsOf(v, isWrite)
        if (p === null) return refuse(c, 503, 'seerr_unavailable', 'Request content is not available right now')
        const advanced = isAdvanced(p)
        if (kind === 'service' && !advanced) return refuse(c, 403, 'forbidden', 'Not available for this account')
        if (kind === 'request_create') {
          const b = buildCreateBody(body, advanced)
          if (!b) return refuse(c, 400, 'invalid', 'Not a request')
          sendBody = b
        }
        if (kind === 'request_delete') {
          const stored = await storedRequest(v, found.id!)
          if (!stored.request) {
            // C2: Seerr's own words on a failure of its own can carry internal detail
            if (stored.status === 200 || stored.status >= 500) return refuse(c, 502, 'seerr_unavailable', 'Request content is not available right now')
            return answer(c, stored.status, scrubUsers(stored.data, v.seerrUserId) ?? { code: 'not_found', message: 'No such request' })
          }
          // M5: delete your own, or manage requests (Seerr itself lets anyone delete a waiting one). There is no edit:
          // the app sends a new request instead (one request flow, 2026-12-11)
          if (stored.request.ownerId !== v.seerrUserId && !hasPerm(p, PERM.MANAGE_REQUESTS)) return refuse(c, 403, 'not_own', 'Not your request')
        }
      }

      const res = await opts.client.call(v.actor, path, {
        method: found.rule.method,
        query,
        body: sendBody,
        acceptLanguage: c.req.header('accept-language'),
      })
      // C2: Seerr's own words on a failure of its own can carry internal detail
      if (res.status >= 500) return refuse(c, 502, 'seerr_unavailable', 'Request content is not available right now')
      // Seerr's 401 would read as "signed out" in the app; with our key it only means Seerr refused this account
      const status = res.status === 401 ? 403 : res.status
      // the cache rule is on this answer too (jsonApi)
      if (status === 204 || res.data === null) return c.body(null, status === 204 ? 204 : (status as 200))
      return answer(c, status, scrubUsers(res.data, v.seerrUserId))
    } catch (e) {
      if (e instanceof SeerrUnavailable) return refuse(c, e.reason === 'no_key' ? 503 : 502, e.reason === 'no_key' ? 'not_configured' : 'seerr_unavailable', 'Request content is not available right now')
      throw e
    }
  })

  return app
}
