// Tests of Request content on the app's side: Seerr calls go to our own server with the Jellyfin sign-in (never a Seerr key or cookie), the server's answers become the account states, and what the old per-person sign-in kept in this browser goes.
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAppConfig } from '../config'
import { useSessionStore, type CurrentSession } from '../../stores/session'
import { buildSeerrUrl, seerrFetch, serverCode, SeerrError } from './client'
import { ensureSeerrBinding, refreshSeerr, useSeerrStore } from './session'
import { noPasswordMarker } from '../seerrAccess'

const AUTH = 'MediaBrowser Client="Wholphin Web", Token="tok"'

function signIn() {
  useSessionStore.setState({
    current: {
      server: { id: 's1', url: 'http://jf.example', name: 'Home media' },
      user: { id: 'u1', name: 'Noa' },
      userDto: {},
      api: { authorizationHeader: AUTH },
    } as unknown as CurrentSession,
  })
}

type Answer = { status: number; body: unknown }
function answer(byPath: Record<string, Answer>) {
  const fetchMock = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
    const path = String(url).replace(/\?.*$/, '')
    const a = byPath[path] ?? { status: 404, body: { code: 'not_found' } }
    return new Response(JSON.stringify(a.body), { status: a.status, headers: { 'content-type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  setAppConfig({ seerrServer: true, seerrProxyPath: '/seerr-proxy' })
  signIn()
})

afterEach(() => {
  setAppConfig({})
  useSessionStore.setState({ current: null })
  vi.unstubAllGlobals()
})

describe('Seerr through our server', () => {
  it('asks /wh-api/seerr with the Jellyfin sign-in, never a Seerr key or cookie', async () => {
    const f = answer({ '/wh-api/seerr/search': { status: 200, body: { results: [] } } })
    expect(buildSeerrUrl('/search', { query: "a b Kumiko, the (Treasure) Hunter's!" })).toBe('/wh-api/seerr/search?query=a%20b%20Kumiko%2C%20the%20%28Treasure%29%20Hunter%27s%21')
    await seerrFetch('/search', { query: { query: 'dune' } })
    const init = f.mock.calls[0][1] as RequestInit
    const headers = init.headers as Record<string, string>
    expect(headers.Authorization).toBe(AUTH)
    expect(headers['X-Api-Key']).toBeUndefined()
    expect(init.credentials).toBe('omit')
  })

  it('leaves null body fields out (Seerr refuses `"serverId": null`) and refuses an answer that is not JSON', async () => {
    const f = answer({ '/wh-api/seerr/request': { status: 201, body: { id: 1 } } })
    await seerrFetch('/request', { method: 'POST', body: { mediaType: 'movie', mediaId: 5, serverId: null, tags: [] } })
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string)).toEqual({ mediaType: 'movie', mediaId: 5, tags: [] })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })))
    await expect(seerrFetch('/settings/public')).rejects.toMatchObject({ status: 502 })
  })

  it('reads our server’s reason from an error', async () => {
    answer({ '/wh-api/seerr/auth/me': { status: 403, body: { code: 'no_seerr_account', message: 'No request account yet' } } })
    const e = await seerrFetch('/auth/me').catch((x: unknown) => x)
    expect(e).toBeInstanceOf(SeerrError)
    expect(serverCode(e)).toBe('no_seerr_account')
  })

  it.each([
    [{ status: 403, body: { code: 'no_seerr_account' } }, 'noAccount', true],
    [{ status: 403, body: { code: 'no_password' } }, 'notEligible', true],
    [{ status: 503, body: { code: 'not_configured' } }, 'unavailable', false],
    [{ status: 409, body: { code: 'account_conflict' } }, 'error', true],
  ] as const)('turns %j into the %s state', async (me, status, available) => {
    answer({ '/wh-api/seerr/auth/me': me })
    await refreshSeerr()
    expect(useSeerrStore.getState()).toMatchObject({ status, available })
  })

  it('is linked through the server when the account exists, and forgets what the old per-person sign-in kept', async () => {
    localStorage.setItem('wholphin.seerr.links.v1', JSON.stringify({ 's1:u1': { method: 'apiKey', username: null, seerrUserId: 2, linkedAt: 1 } }))
    sessionStorage.setItem('wholphin.seerr.apikeys.v1', JSON.stringify({ 's1:u1': 'an-admin-level-seerr-key' }))
    answer({
      '/wh-api/seerr/auth/me': { status: 200, body: { id: 2, permissions: 32, displayName: 'Noa' } },
      '/wh-api/seerr/settings/public': { status: 200, body: { mediaServerType: 2 } },
    })
    ensureSeerrBinding()
    expect(localStorage.getItem('wholphin.seerr.links.v1')).toBeNull()
    expect(sessionStorage.getItem('wholphin.seerr.apikeys.v1')).toBeNull()
    await refreshSeerr()
    const st = useSeerrStore.getState()
    expect(st.status).toBe('linked')
    expect(st.user).toMatchObject({ id: 2 })
  })

  it('asks who the person is and the public settings at once (one round trip), not one after the other', async () => {
    let settingsAsked: () => void = () => undefined
    const asked = new Promise<void>((r) => (settingsAsked = r))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
        if (String(url).includes('/settings/public')) {
          settingsAsked()
          return json({ mediaServerType: 2 })
        }
        // who-am-I answers only once the settings were asked too: one after the other would never finish
        await asked
        return json({ id: 2, permissions: 32, displayName: 'Noa' })
      }),
    )
    await refreshSeerr()
    expect(useSeerrStore.getState().status).toBe('linked')
  })

  it('is unavailable when this deployment has no Request content, and asks nothing', async () => {
    setAppConfig({ seerrProxyPath: '/seerr-proxy' })
    const f = answer({})
    await refreshSeerr()
    expect(useSeerrStore.getState()).toMatchObject({ status: 'unavailable', available: false })
    expect(f).not.toHaveBeenCalled()
  })
})

describe('the no-password list at the sign-up finish', () => {
  const withVersion = (version: string | null) => {
    const cur = useSessionStore.getState().current!
    useSessionStore.setState({ current: { ...cur, server: { ...cur.server, version } } })
  }

  it('marks wherever our server keeps the list, Request content on or not, and not on a server known to be 10.11', async () => {
    setAppConfig({})
    expect(noPasswordMarker()).toBeUndefined()
    setAppConfig({ noPasswordList: true })
    const f = answer({ '/wh-api/seerr-access/no-password': { status: 200, body: {} } })
    for (const [version, marks] of [['12.4.0', 1], [null, 1], ['10.11.11', 0]] as const) {
      f.mockClear()
      withVersion(version)
      await noPasswordMarker()!()
      expect(f.mock.calls.length, String(version)).toBe(marks)
    }
  })
})
