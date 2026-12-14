// HTTP client for the sign-up API (/wh-api/signup on our own server): one function per route, errors as SignupError.
import { isOwnApiCode, ownApiRequest, type OwnApiFailure } from '../ownApi'
import { SignupError } from './errors'
import { followAdminEvents, followEvents } from './events'
import { SIGNUP_ERROR_CODES } from './types'
import type {
  ApproveBody,
  BeginBody,
  LinkBody,
  LinkResult,
  ProgressBody,
  RejectBody,
  RenewBody,
  ResetSubmitBody,
  SignupApi,
  SignupChallenge,
  SignupClaim,
  SignupCount,
  SignupInfo,
  SignupRow,
  SignupSettings,
  SignupState,
  SignupStatus,
  SignupSubmitBody,
} from './types'

/** Same origin, so the app's connect-src 'self' covers it and no CORS is involved. */
export const SIGNUP_BASE = '/wh-api/signup'

export interface HttpSignupOptions {
  base?: string
  /**
   * The admin panel's Jellyfin authorization header (`MediaBrowser Client=…, Token="…"`), read at call time;
   * null when signed out. The server takes only the token from it. Never sent on the public routes.
   */
  adminAuthorization: () => string | null
  fetchImpl?: typeof fetch
}

function signupFailure(f: OwnApiFailure): SignupError {
  if (f.kind === 'network') return new SignupError('network', f.message)
  if (f.kind === 'not_an_answer') return new SignupError('unknown', `Not an answer of the sign-up API (HTTP ${f.status})`, f.status)
  return new SignupError(isOwnApiCode(SIGNUP_ERROR_CODES, f.code) ? f.code : 'unknown', f.message ?? `HTTP ${f.status}`, f.status, f.retryAfterS)
}

export function createHttpSignupApi(opts: HttpSignupOptions): SignupApi {
  const base = (opts.base ?? SIGNUP_BASE).replace(/\/+$/, '')
  const doFetch = opts.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init))

  async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, asAdmin = false, authorization?: string | null): Promise<T> {
    // the admin routes carry the panel's own sign-in, read at call time; the public ones nothing (done: the person's own)
    const auth = asAdmin ? opts.adminAuthorization() : authorization
    if (asAdmin && !auth) throw new SignupError('unauthorized', 'Not signed in')
    return ownApiRequest<T>(base + path, { method, body, authorization: auth, fetchImpl: doFetch }, signupFailure)
  }

  const id = (rid: string) => `/admin/requests/${encodeURIComponent(rid)}`

  return {
    info: () => request<SignupInfo>('GET', '/info'),
    challenge: () => request<SignupChallenge>('GET', '/challenge'),
    submit: (body: SignupSubmitBody) => request<{ ticket: string }>('POST', '', body),
    requestReset: (body: ResetSubmitBody) => request<{ ticket: string }>('POST', '/reset', body),
    status: (ticket: string) => request<SignupStatus>('POST', '/status', { ticket }),
    claim: (ticket: string) => request<SignupClaim>('POST', '/claim', { ticket }),
    done: (ticket: string, authorization?: string | null) => request<void>('POST', '/done', { ticket }, false, authorization),
    withdraw: (ticket: string) => request<void>('POST', '/withdraw', { ticket }),
    askNewLink: (ticket: string) => request<void>('POST', '/new-link', { ticket }),
    events: (ticket: string, onChange: () => void, signal: AbortSignal, onStatus?: (up: boolean) => void) =>
      followEvents({
        open: (s) =>
          doFetch(base + '/events', {
            method: 'POST',
            headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticket }),
            credentials: 'omit',
            cache: 'no-store',
            signal: s,
          }),
        onEvent: (event) => {
          if (event === 'changed') onChange()
        },
        onStatus,
        signal,
        // the server no longer knows the ticket: retrying will not change that
        stopOn: (status) => status === 404 || status === 400,
      }),
    admin: {
      count: () => request<SignupCount>('GET', '/admin/count', undefined, true),
      list: (states?: readonly SignupState[]) =>
        request<SignupRow[]>('GET', `/admin/requests${states?.length ? `?state=${states.map(encodeURIComponent).join(',')}` : ''}`, undefined, true),
      begin: (rid: string, body: BeginBody) => request<SignupRow>('POST', `${id(rid)}/begin`, body, true),
      progress: (rid: string, body: ProgressBody) => request<SignupRow>('POST', `${id(rid)}/progress`, body, true),
      approve: (rid: string, body: ApproveBody) => request<SignupRow>('POST', `${id(rid)}/approve`, body, true),
      abandon: (rid: string) => request<SignupRow>('POST', `${id(rid)}/abandon`, {}, true),
      reject: (rid: string, body: RejectBody) => request<SignupRow>('POST', `${id(rid)}/reject`, body, true),
      link: (rid: string, body: LinkBody) => request<LinkResult>('POST', `${id(rid)}/link`, body, true),
      renew: (rid: string, body: RenewBody) => request<SignupRow>('POST', `${id(rid)}/renew`, body, true),
      resendMail: (rid: string) => request<SignupRow>('POST', `${id(rid)}/mail`, {}, true),
      remove: (rid: string) => request<void>('DELETE', id(rid), undefined, true),
      getSettings: () => request<SignupSettings>('GET', '/admin/settings', undefined, true),
      putSettings: (settings: SignupSettings) => request<SignupSettings>('PUT', '/admin/settings', settings, true),
      events: (onChange: (rev: number) => void, signal: AbortSignal, onStatus?: (up: boolean) => void) =>
        followAdminEvents({ url: base + '/admin/events', authorization: opts.adminAuthorization, fetchImpl: doFetch, onChange, signal, onStatus }),
    },
  }
}
