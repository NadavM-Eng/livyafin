// One call to our own server's JSON API (/wh-api/…, same origin): JSON both ways, no cookies, never cached; a missing route that comes back as the app's index.html is no answer. Each API turns a failure into its own error type (sign-up and Seerr access: an OwnApiError of their own).

/**
 * An error of the sign-up or Seerr access API: the server's `{ code, message }` with its HTTP status (0: no answer at
 * all). Each API subclasses it with its own codes, so `instanceof` tells them apart.
 */
export class OwnApiError<Code extends string> extends Error {
  readonly code: Code
  readonly status: number
  /** Same shape as SeerrError: the shared QueryClient's retry rule reads `response.status` (no retry on 4xx). */
  readonly response: { status: number }
  /** For `rate_limited`: how long the server asks to wait (its Retry-After), when it said. */
  readonly retryAfterS: number | null
  constructor(name: string, code: Code, message: string, status: number, retryAfterS: number | null) {
    super(message)
    this.name = name
    this.code = code
    this.status = status
    this.response = { status }
    this.retryAfterS = retryAfterS
  }
}

/** True for one of an API's own codes (the server's `code` arrives as untrusted JSON). */
export function isOwnApiCode<C extends string>(codes: readonly C[], v: unknown): v is C {
  return typeof v === 'string' && (codes as readonly string[]).includes(v)
}

export type OwnApiFailure =
  | { kind: 'network'; message: string }
  /** A 2xx that is not JSON: the app's index.html, for a route this server does not have. */
  | { kind: 'not_an_answer'; status: number }
  /** The server's refusal: its `{ code, message }` as sent, and its Retry-After in seconds. */
  | { kind: 'refused'; status: number; code: unknown; message: string | null; retryAfterS: number | null }

export interface OwnApiCall {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  /** The app's Jellyfin authorization header, on the routes that ask who is calling. */
  authorization?: string | null
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

/** One call; `fail` builds the error that is thrown (SignupError, SeerrAccessError, QcHttpError). A 204 answers undefined. */
export async function ownApiRequest<T>(url: string, call: OwnApiCall, fail: (f: OwnApiFailure) => Error): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (call.body !== undefined) headers['Content-Type'] = 'application/json'
  if (call.authorization) headers.Authorization = call.authorization
  let res: Response
  try {
    res = await (call.fetchImpl ?? fetch)(url, {
      method: call.method,
      headers,
      body: call.body === undefined ? undefined : JSON.stringify(call.body),
      // the server uses no cookies; Seerr's or other services' cookies on this host name stay out of it
      credentials: 'omit',
      cache: 'no-store',
      signal: call.signal,
    })
  } catch (e) {
    if (call.signal?.aborted) throw e
    throw fail({ kind: 'network', message: e instanceof Error ? e.message : 'Network error' })
  }
  if (res.status === 204) return undefined as T
  let data: unknown = null
  let json = false
  try {
    data = await res.json()
    json = true
  } catch {
    // not JSON: handled below
  }
  // A missing route can come back as the app's index.html with 200 (the dev server and static.ts fall back to it):
  // that is not an answer of our API (agreed with the admin panel, 2026-12-08).
  if (res.ok && !json) throw fail({ kind: 'not_an_answer', status: res.status })
  if (!res.ok) {
    const err = (data && typeof data === 'object' ? data : {}) as { code?: unknown; message?: unknown }
    // the real wait, for "Try again in 40 minutes" (seconds, as the server sends it)
    const after = Number(res.headers.get('retry-after'))
    throw fail({
      kind: 'refused',
      status: res.status,
      code: err.code,
      message: typeof err.message === 'string' ? err.message : null,
      retryAfterS: Number.isFinite(after) && after > 0 ? Math.round(after) : null,
    })
  }
  return data as T
}
