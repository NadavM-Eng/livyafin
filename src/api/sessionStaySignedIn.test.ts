// Proof for security review F6 (and N7): with "Stay signed in on this device" unticked, no working token is left in the browser's storage, and leaving the profile ends its Jellyfin session (there is no Seerr session in the browser to end: nobody signs in to Seerr).
// @vitest-environment jsdom
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jellyfin, leaveUser, loginWithPassword, needsLogin } from './session'
import { setAppConfig } from './config'
import { SESSION_STORAGE_KEY, setUserProtection, useSessionStore, type SavedServer } from '../stores/session'

const SERVER = 'http://jf.test'
const SID = '0123456789abcdef0123456789abcdef'
const UID = 'fedcba9876543210fedcba9876543210'
const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const server: SavedServer = { id: SID, name: 'Test', url: SERVER, version: '10.11.11', lastUsed: 1 }
let loggedOut: string[] = []

function respond(config: InternalAxiosRequestConfig, status: number, data: unknown): AxiosResponse {
  return { data, status, statusText: '', headers: {}, config }
}

/** Everything this origin keeps in the browser that survives closing it, plus the tab's session storage. */
function everythingStored(): string {
  const all: string[] = []
  for (const store of [localStorage, sessionStorage]) {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i) ?? ''
      all.push(`${k}=${store.getItem(k) ?? ''}`)
    }
  }
  return all.join('\n')
}

/** A new page in a browser that was closed: the store starts again from what storage holds. */
async function reopenBrowser() {
  const kept = localStorage.getItem(SESSION_STORAGE_KEY)
  // clearing the page's memory writes too: put back what the closed browser had kept
  useSessionStore.setState({ users: {}, servers: {}, current: null })
  if (kept) localStorage.setItem(SESSION_STORAGE_KEY, kept)
  else localStorage.removeItem(SESSION_STORAGE_KEY)
  await useSessionStore.persist.rehydrate()
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  loggedOut = []
  setAppConfig({})
  jellyfin.createApi(SERVER).axiosInstance.defaults.adapter = async (config) => {
    const url = config.url ?? ''
    const auth = String((config.headers as Record<string, unknown> | undefined)?.Authorization ?? '')
    if (url.endsWith('/Users/AuthenticateByName')) return respond(config, 200, { AccessToken: TOKEN, ServerId: SID, User: { Id: UID, Name: 'tester' } })
    if (url.endsWith('/Users/Me')) return respond(config, 200, { Id: UID, Name: 'tester' })
    if (url.endsWith('/System/Info/Public')) return respond(config, 200, { Id: SID, ServerName: 'Test', Version: '10.11.11' })
    if (url.endsWith('/Sessions/Logout')) {
      loggedOut.push(auth)
      return respond(config, 204, '')
    }
    return respond(config, 404, '')
  }
  useSessionStore.setState({ servers: {}, users: {}, mostRecent: { serverId: null, userId: null }, current: null, status: 'ready' })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the signed-out notice (flow test F05, G03)', () => {
  it('goes away when someone signs in', async () => {
    useSessionStore.setState({ signedOut: { serverId: SID, userId: UID, name: 'tester' } })
    await loginWithPassword(server, 'tester', 'pw', { remember: true })
    expect(useSessionStore.getState().signedOut).toBeNull()
  })
})

describe('leaving a profile that does not stay signed in (security review N7)', () => {
  it('asks nothing of Seerr: the browser holds no Seerr session since nobody signs in to it', async () => {
    const calls: string[] = []
    setAppConfig({ seerrProxyPath: '/seerr-proxy', seerrServer: true })
    await loginWithPassword(server, 'tester', 'pw', { remember: false })
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url))
      return new Response(null, { status: 204 })
    })
    leaveUser()
    await new Promise((r) => setTimeout(r, 50))
    expect(calls.filter((u) => /seerr/i.test(u))).toEqual([])
  })
})

describe('"Stay signed in on this device" (security review F6)', () => {
  it('unticked: the session works, the token never reaches storage, and a reopened browser has to ask for the password', async () => {
    const session = await loginWithPassword(server, 'tester', 'pw', { remember: false })
    expect(session.user.accessToken).toBe(TOKEN)
    expect(useSessionStore.getState().current?.user.accessToken).toBe(TOKEN)
    expect(everythingStored()).not.toContain(TOKEN)

    await reopenBrowser()
    const saved = useSessionStore.getState().users[`${SID}:${UID}`]
    expect(saved).toMatchObject({ name: 'tester', accessToken: null, requireLogin: true })
    expect(needsLogin(saved)).toBe(true)
    expect(everythingStored()).not.toContain(TOKEN)
  })

  it('ticked: the person stays signed in, as before', async () => {
    await loginWithPassword(server, 'tester', 'pw', { remember: true })
    await reopenBrowser()
    const saved = useSessionStore.getState().users[`${SID}:${UID}`]
    expect(saved).toMatchObject({ accessToken: TOKEN, requireLogin: false })
  })

  it('unticked after an earlier ticked sign-in takes the old stored token away', async () => {
    await loginWithPassword(server, 'tester', 'pw', { remember: true })
    expect(everythingStored()).toContain(TOKEN)
    await loginWithPassword(server, 'tester', 'pw', { remember: false })
    expect(everythingStored()).not.toContain(TOKEN)
  })

  it('leaving an unremembered session also ends it on the server', async () => {
    await loginWithPassword(server, 'tester', 'pw', { remember: false })
    leaveUser()
    await vi.waitFor(() => expect(loggedOut).toHaveLength(1))
    expect(loggedOut[0]).toContain(`Token="${TOKEN}"`)
    expect(useSessionStore.getState().current).toBeNull()
  })

  it('leaving a remembered session keeps it, as the TV app does', async () => {
    await loginWithPassword(server, 'tester', 'pw', { remember: true })
    leaveUser()
    await new Promise((r) => setTimeout(r, 20))
    expect(loggedOut).toEqual([])
  })

  it('choosing "Require login" later takes the token out of storage; the open session keeps working', async () => {
    await loginWithPassword(server, 'tester', 'pw', { remember: true })
    setUserProtection(SID, UID, { pin: null, requireLogin: true })
    expect(everythingStored()).not.toContain(TOKEN)
    expect(useSessionStore.getState().current?.user.accessToken).toBe(TOKEN)
  })
})
