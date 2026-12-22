// @vitest-environment jsdom
// A saved server keeps its address: adding or signing in to a server that is saved at another address says so and changes nothing.
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore, type SavedServer } from '../stores/session'
import { setAppConfig } from './config'
import { connectToServer, ensurePresetServer, getSession, jellyfin, loginWithPassword, signInWithToken } from './session'

const A: SavedServer = { id: 'a'.repeat(32), name: 'A', url: 'https://a.test', version: '10.11.11', lastUsed: 1 }
const B: SavedServer = { id: 'b'.repeat(32), name: 'B', url: 'https://b.test', version: '10.11.11', lastUsed: 1 }
const UID = 'c'.repeat(32)

/** The id the answering server gives, in its public info and in its sign-in answer. */
let publicId = ''
let signInId = ''
const saved = () => {
  const { servers, users } = useSessionStore.getState()
  return JSON.stringify({ servers, users })
}

beforeEach(() => {
  jellyfin.createApi(A.url).axiosInstance.defaults.adapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    const data = config.url?.endsWith('/AuthenticateByName')
      ? { AccessToken: 'tok-new', ServerId: signInId, User: { Id: UID, Name: 'x' } }
      : config.url?.endsWith('/Users/Me')
        ? { Id: UID, Name: 'x' }
        : { Id: publicId, ServerName: 'S', Version: '10.11.11', ProductName: 'Jellyfin Server', StartupWizardCompleted: true }
    return { data, status: 200, statusText: '', headers: {}, config }
  }
  useSessionStore.setState({
    servers: { [A.id]: A, [B.id]: B },
    users: { [`${A.id}:${UID}`]: { id: UID, serverId: A.id, name: 'x', accessToken: 'tok-a', primaryImageTag: null, pin: null, requireLogin: false, lastUsed: 1 } },
    current: null,
    mostRecent: { serverId: null, userId: null },
    presetServerId: null,
  })
})

describe('a saved server keeps its address', () => {
  it('adding it at another address is refused, naming the saved one', async () => {
    publicId = A.id
    const before = saved()
    await expect(connectToServer('https://other.test')).rejects.toMatchObject({ kind: 'saved-elsewhere', message: A.url })
    expect(saved()).toBe(before)
  })

  it('adding it at its own address, or a server that is not saved, works', async () => {
    publicId = A.id
    expect((await connectToServer('https://A.test:443/')).server.id).toBe(A.id)
    publicId = 'd'.repeat(32)
    expect((await connectToServer('https://other.test')).server.id).toBe(publicId)
  })

  it('a sign-in answered for a server saved at another address is refused', async () => {
    signInId = A.id
    const before = saved()
    await expect(loginWithPassword(B, 'x', 'pw')).rejects.toMatchObject({ kind: 'saved-elsewhere', message: A.url })
    expect(saved()).toBe(before)
    expect(getSession()).toBeNull()
  })

  it('a server set up anew at the same address signs in under its new id and leaves one entry', async () => {
    signInId = 'd'.repeat(32)
    await loginWithPassword(B, 'x', 'pw')
    expect(getSession()?.server).toMatchObject({ id: signInId, url: B.url })
    expect(Object.keys(useSessionStore.getState().servers)).toEqual([A.id, signInId])
  })

  it('the site’s own server set up anew keeps its entry, which the sign-in page points at', async () => {
    useSessionStore.setState({ presetServerId: B.id })
    signInId = 'd'.repeat(32)
    await loginWithPassword(B, 'x', 'pw')
    expect(useSessionStore.getState().servers[B.id]).toBeTruthy()
  })

  it('config.json still moves the site’s own server, with its people', async () => {
    publicId = A.id
    setAppConfig({ serverUrl: 'https://moved.test' })
    await ensurePresetServer()
    setAppConfig({})
    const { servers, users } = useSessionStore.getState()
    expect(servers[A.id].url).toBe('https://moved.test')
    expect(users[`${A.id}:${UID}`].accessToken).toBe('tok-a')
  })

  it('a ready token for another address is refused', async () => {
    const before = saved()
    await expect(signInWithToken('https://other.test', { Id: A.id }, { Id: UID }, 'tok')).rejects.toMatchObject({ kind: 'saved-elsewhere' })
    expect(saved()).toBe(before)
  })
})
