// HTTP client for Seerr access on our own server (/wh-api/seerr-access): the viewer's ask and the administrator's connection and list, errors as SeerrAccessError.
import { isOwnApiCode, ownApiRequest, type OwnApiFailure } from '../ownApi'
import { followAdminEvents } from '../signup/events'
import { SeerrAccessError } from './errors'
import { SEERR_ACCESS_ERRORS } from './types'
import type {
  AccessCount,
  AccessGrant,
  AccessRow,
  AccessState,
  MyAccess,
  NoPasswordMark,
  PersonAccess,
  SeerrAccessAdminApi,
  SeerrAccessViewerApi,
  SeerrConnection,
  SeerrKeyTest,
} from './types'

/** Same origin, so the app's connect-src 'self' covers it and no CORS is involved. */
export const SEERR_ACCESS_BASE = '/wh-api/seerr-access'

export interface SeerrAccessApi {
  viewer: SeerrAccessViewerApi
  admin: SeerrAccessAdminApi
}

export interface HttpSeerrAccessOptions {
  base?: string
  /**
   * The signed-in person's Jellyfin authorization header (`MediaBrowser Client=…, Token="…"`), read at call time;
   * null when signed out. The server takes only the token from it and decides from Jellyfin who the person is and
   * whether they are an administrator.
   */
  authorization: () => string | null
  fetchImpl?: typeof fetch
}

function accessFailure(f: OwnApiFailure): SeerrAccessError {
  if (f.kind === 'network') return new SeerrAccessError('network', f.message)
  if (f.kind === 'not_an_answer') return new SeerrAccessError('not_found', `Not an answer of the Seerr access API (HTTP ${f.status})`, 404)
  const code = isOwnApiCode(SEERR_ACCESS_ERRORS, f.code) ? f.code : f.status === 404 ? 'not_found' : 'unknown'
  return new SeerrAccessError(code, f.message ?? `HTTP ${f.status}`, f.status, f.retryAfterS)
}

export function createHttpSeerrAccessApi(opts: HttpSeerrAccessOptions): SeerrAccessApi {
  const base = (opts.base ?? SEERR_ACCESS_BASE).replace(/\/+$/, '')
  const doFetch = opts.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init))

  async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
    const auth = opts.authorization()
    if (!auth) throw new SeerrAccessError('unauthorized', 'Not signed in')
    return ownApiRequest<T>(base + path, { method, body, authorization: auth, fetchImpl: doFetch }, accessFailure)
  }

  const ask = (id: string) => `/admin/asks/${encodeURIComponent(id)}`

  return {
    viewer: {
      mine: () => request<MyAccess>('GET', '/mine'),
      ask: (note?: string) => request<MyAccess>('POST', '/ask', note ? { note } : {}),
      cancel: () => request<MyAccess>('DELETE', '/mine'),
      markNoPassword: () => request<void>('POST', '/no-password', {}),
    },
    admin: {
      getConnection: (check?: boolean) => request<SeerrConnection>('GET', `/admin/connection${check ? '?check=1' : ''}`),
      testKey: (apiKey: string) => request<SeerrKeyTest>('POST', '/admin/connection/test', { apiKey }),
      saveKey: (apiKey: string) => request<SeerrConnection>('PUT', '/admin/connection', { apiKey }),
      removeKey: () => request<SeerrConnection>('DELETE', '/admin/connection'),
      count: () => request<AccessCount>('GET', '/admin/count'),
      list: (states?: AccessState[]) =>
        request<AccessRow[]>('GET', `/admin/asks${states?.length ? `?state=${states.map(encodeURIComponent).join(',')}` : ''}`),
      approve: (id: string) => request<AccessRow>('POST', `${ask(id)}/approve`, {}),
      decline: (id: string, o?: { reason?: string }) => request<AccessRow>('POST', `${ask(id)}/decline`, o?.reason ? { reason: o.reason } : {}),
      remove: (id: string) => request<void>('DELETE', ask(id)),
      grant: (jellyfinUserId: string) => request<AccessGrant>('POST', '/admin/grant', { jellyfinUserId }),
      noPasswordList: () => request<NoPasswordMark[]>('GET', '/admin/no-password'),
      clearNoPassword: (id: string) => request<void>('DELETE', `/admin/no-password/${encodeURIComponent(id)}`),
      person: (jellyfinUserId: string) => request<PersonAccess>('GET', `/admin/person/${encodeURIComponent(jellyfinUserId)}`),
      revoke: (jellyfinUserId: string) => request<PersonAccess>('POST', `/admin/person/${encodeURIComponent(jellyfinUserId)}/revoke`, {}),
      events: (onChange: (rev: number) => void, signal: AbortSignal, onStatus?: (live: boolean) => void) =>
        followAdminEvents({ url: base + '/admin/events', authorization: opts.authorization, fetchImpl: doFetch, onChange, signal, onStatus }),
    },
  }
}
