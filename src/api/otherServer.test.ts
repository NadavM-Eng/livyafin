// @vitest-environment jsdom
// A site with its own server that lets people sign in to other ones: what start-up restores, what the site hides there, and that our own server never gets another server's sign-in.
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionStore, type SavedServer, type SavedUser } from '../stores/session'
import { getAppConfig, onOtherServer, setAppConfig } from './config'
import { checkQrNonce } from './qcPopup/client'
import { getSession, initSession, jellyfin, ownAuthorization, signOut } from './session'

const HOME = { id: 'a'.repeat(32), name: 'Home', url: 'https://home.test', version: '10.11.11', lastUsed: 1 }
const OTHER = { id: 'b'.repeat(32), name: 'Other', url: 'https://other.test', version: '10.11.11', lastUsed: 1 }
const UID = 'c'.repeat(32)
const person = (s: SavedServer): SavedUser => ({ id: UID, serverId: s.id, name: 'tester', accessToken: `tok-${s.name}`, primaryImageTag: null, pin: null, requireLogin: false, lastUsed: 1 })

let config: object

beforeEach(() => {
  localStorage.clear()
  config = { serverUrl: HOME.url, otherServers: true, signup: true, seerrServer: true, settingsSync: true }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(config))))
  setAppConfig({})
  jellyfin.createApi(HOME.url).axiosInstance.defaults.adapter = async (c: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    const server = c.url?.startsWith(OTHER.url) ? OTHER : HOME
    const data = c.url?.endsWith('/Users/Me') ? { Id: UID, Name: 'tester' } : { Id: server.id, ServerName: server.name, Version: server.version }
    return { data, status: 200, statusText: '', headers: {}, config: c }
  }
  useSessionStore.setState({
    servers: { [HOME.id]: HOME, [OTHER.id]: OTHER },
    users: { [`${HOME.id}:${UID}`]: person(HOME), [`${OTHER.id}:${UID}`]: person(OTHER) },
    mostRecent: { serverId: OTHER.id, userId: UID },
    status: 'init',
    current: null,
    selectedServerId: null,
    presetServerId: null,
  })
})

afterEach(() => vi.unstubAllGlobals())

const start = () => initSession({ signInAutomatically: true })

describe('signing in to another server', () => {
  it('locked (the default): a sign-in on another server is not restored', async () => {
    config = { serverUrl: HOME.url, signup: true }
    await start()
    expect(getSession()).toBeNull()
    expect(useSessionStore.getState().selectedServerId).toBe(HOME.id)
    expect(getAppConfig().signup).toBe(true)
  })

  it('allowed: a reload stays there, without anything the site adds; signed out, it opens on its own server', async () => {
    await start()
    expect(getSession()?.server.id).toBe(OTHER.id)
    expect(onOtherServer()).toBe(true)
    expect(getAppConfig()).toEqual({ serverUrl: HOME.url, otherServers: true })
    await signOut()
    await start()
    expect(useSessionStore.getState().selectedServerId).toBe(HOME.id)
    expect(getAppConfig()).toMatchObject({ signup: true, seerrServer: true, settingsSync: true })
  })

  it('never shows our server another server’s sign-in', async () => {
    await start()
    vi.mocked(fetch).mockClear()
    expect(getSession()?.api.accessToken).toBe('tok-Other')
    expect(ownAuthorization()).toBeNull()
    await expect(checkQrNonce(getSession()?.api.authorizationHeader ?? '', 'nonce')).rejects.toThrow('On another server')
    expect(fetch).not.toHaveBeenCalled()
  })
})
