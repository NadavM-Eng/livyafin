// The layers every JSON router of ours (/wh-api/…) repeats, written once: the guards set up before any route, answers with the router's cache rule, refusals with Retry-After, and the refusal of a failed sign-in or administrator check. Each router keeps its own codes and words.
import type { Context, Env, Hono, MiddlewareHandler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { AdminCheck } from './adminCheck.ts'
import type { ServerConfig } from './config.ts'
import { sameOriginJson } from './sameOriginJson.ts'
import type { SignedIn } from './signedIn.ts'
import type { RateLimiter } from './signup/rateLimit.ts'

/** A JSON answer with the router's cache headers. */
export type Answer = (c: Context, status: number, body: unknown) => Response
/** `{ code, message }` with the router's cache headers, and Retry-After when given. */
export type Refuse = (c: Context, status: number, code: string, message: string, retryAfterS?: number) => Response

/** 'private': answers that depend on who asks (`private, no-store`, Vary: Authorization); 'no-store' for the rest. */
export type CacheRule = 'no-store' | 'private'

function setCache(c: Context, rule: CacheRule) {
  c.header('cache-control', rule === 'private' ? 'private, no-store' : 'no-store')
  if (rule === 'private') c.header('vary', 'Authorization')
}

/** `answer` and `refuse` for a router with this cache rule. */
export function jsonAnswers(cache: CacheRule): { answer: Answer; refuse: Refuse } {
  const answer: Answer = (c, status, body) => {
    setCache(c, cache)
    return c.json(body, status as 200)
  }
  const refuse: Refuse = (c, status, code, message, retryAfterS) => {
    if (retryAfterS) c.header('retry-after', String(retryAfterS))
    return answer(c, status, { code, message })
  }
  return { answer, refuse }
}

export interface JsonApiOptions {
  cfg: Pick<ServerConfig, 'trustProxy'>
  /** The largest body this router reads, in bytes. */
  bodyMax: number
  /** The 413 for a bigger body, in this router's words. */
  tooLarge: { code: string; message: string }
  cache: CacheRule
  /**
   * An error nobody caught: logged under `log` and answered 500 `internal`. `known` answers this router's own error type
   * first. Without it, the server's own handler (app.ts) answers.
   */
  errors?: { log: string; known?: (err: Error, c: Context) => Response | undefined }
}

/**
 * Sets up `app` the way each of our JSON routers starts, before any route is registered (in Hono a middleware covers
 * only the routes registered after it; security, pass-1 note b1): the cache rule on every answer, writes only from our
 * own origin and only as JSON, then the body limit. Returns the router's `answer` and `refuse`.
 */
export function jsonApi<E extends Env>(app: Hono<E>, o: JsonApiOptions): { answer: Answer; refuse: Refuse } {
  const { answer, refuse } = jsonAnswers(o.cache)
  if (o.errors) {
    const { log, known } = o.errors
    app.onError((err, c) => {
      const mine = known?.(err, c)
      if (mine) return mine
      console.error(`${log}: request failed:`, err instanceof Error ? err.message : err)
      return c.json({ code: 'internal', message: 'Something went wrong' }, 500)
    })
  }
  app.use('*', async (c, next) => {
    setCache(c, o.cache)
    await next()
  })
  app.use('*', sameOriginJson(o.cfg))
  app.use('*', bodyLimit({ maxSize: o.bodyMax, onError: (c) => refuse(c, 413, o.tooLarge.code, o.tooLarge.message) }))
  return { answer, refuse }
}

type Refused<T> = Extract<T, { ok: false }>

/** The sign-in refusals' words on the Seerr access routers and the no-password list. */
export const SIGNED_IN_WORDS = {
  rate_limited: 'Too many requests',
  unauthorized: 'Sign in again',
  forbidden: 'Sign in again',
  unavailable: 'Jellyfin did not answer',
} as const satisfies Record<Refused<SignedIn>['reason'], string>

/**
 * A failed sign-in check (signedIn.ts) as this router words it: status and Retry-After as the check says, the reason as
 * the code. `unavailableCode`: the code a 503 carries ('unknown' where that router's clients read it so).
 */
export function refuseSignedIn(c: Context, w: Refused<SignedIn>, refuse: Refuse, words: Record<Refused<SignedIn>['reason'], string>, unavailableCode = 'unavailable'): Response {
  return refuse(c, w.status, w.reason === 'unavailable' ? unavailableCode : w.reason, words[w.reason], w.retryAfterS)
}

export interface AdminGateOptions<E extends Env> {
  checkAdmin: AdminCheck
  refuse: Refuse
  /** Jellyfin could not be asked: 503 with this code and message. */
  unavailable: { code: string; message: string }
  /** Not signed in (401) or not an administrator (403): the reason as the code, with this message. */
  denied: string
  /** A per-administrator limit, counted after the check; over it, 429 `rate_limited` with this message. */
  limit?: { limiter: RateLimiter; message: string }
  /** The administrator, for the routes behind the gate. */
  onAdmin?: (c: Context<E>, userId: string) => void
}

/** Only administrators past this point (security: "administrator" here is Jellyfin's IsAdministrator === true). */
export function adminGate<E extends Env>(o: AdminGateOptions<E>): MiddlewareHandler<E> {
  return async (c, next) => {
    const r = await o.checkAdmin(c.req.header('authorization'))
    if (!r.ok) {
      if (r.reason === 'unavailable') return o.refuse(c, 503, o.unavailable.code, o.unavailable.message)
      return o.refuse(c, r.reason === 'forbidden' ? 403 : 401, r.reason, o.denied)
    }
    if (o.limit) {
      const l = o.limit.limiter.hit(r.userId)
      if (!l.ok) return o.refuse(c, 429, 'rate_limited', o.limit.message, l.retryAfterS)
    }
    o.onAdmin?.(c, r.userId)
    await next()
  }
}
