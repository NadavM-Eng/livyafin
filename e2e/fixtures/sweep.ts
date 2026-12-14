// Sweep of leftover `wholphin-e2e-*` objects (users, libraries, API keys) on the throwaway Jellyfin; run before and after every suite run.
import { AdminApi, E2E_PREFIX } from './adminApi'
import { E2E_RUN_ID, assertThrowaway, e2eDeviceId, testServerAdmin, testServerEnv } from './env'

/** Project names of playwright.config.ts: device ids `wholphin-e2e-[<run>-]<project>[-w<n>]` (auth.setup.ts, fixtures/index.ts). */
const RUN_PROJECTS = ['setup', 'desktop', 'keyboard', 'phone', 'writes', 'admin', 'firefox', 'webkit', 'iphone']

/**
 * Signs out the browser sessions of this run (the storage-state sign-ins and the tests' own UI sign-ins) by removing
 * their devices, which ends their sessions and revokes their tokens on the throwaway server. Only this run's ids
 * (E2E_RUN_ID), so a run on another port keeps its sessions. Returns the device ids removed.
 */
export async function signOutRunDevices(): Promise<string[]> {
  assertThrowaway(testServerEnv().url)
  if (!testServerAdmin()) return []
  const ours = new RegExp(`^${E2E_PREFIX}${E2E_RUN_ID ? `${E2E_RUN_ID}-` : ''}(?:${RUN_PROJECTS.join('|')})(?:-w\\d+)?$`)
  const api = await AdminApi.signIn(e2eDeviceId('sweep'))
  const removed: string[] = []
  try {
    const devices = await api.request<{ Items?: { Id?: string }[] }>('GET', '/Devices')
    for (const d of devices.Items ?? []) {
      if (!d.Id || !ours.test(d.Id)) continue
      await api.request('DELETE', '/Devices', { query: { id: d.Id } }).then(() => removed.push(d.Id!), () => undefined)
    }
  } finally {
    await api.dispose()
  }
  return removed
}

/** Deletes what earlier admin tests left behind. Does nothing without administrator credentials; throws on any server but the throwaway one. Returns what it removed. */
export async function sweepLeftovers(): Promise<string[]> {
  assertThrowaway(testServerEnv().url)
  if (!testServerAdmin()) return []
  const api = await AdminApi.signIn(e2eDeviceId('sweep'))
  const removed: string[] = []
  try {
    const users = await api.request<{ Id: string; Name: string }[]>('GET', '/Users')
    for (const u of users) {
      if (!u.Name.startsWith(E2E_PREFIX) || u.Id === api.userId) continue
      await api.request('DELETE', `/Users/${u.Id}`).then(() => removed.push(`user ${u.Name}`), () => undefined)
    }
    const folders = await api.request<{ Name: string }[]>('GET', '/Library/VirtualFolders')
    for (const f of folders) {
      if (!f.Name.startsWith(E2E_PREFIX)) continue
      await api.request('DELETE', '/Library/VirtualFolders', { query: { name: f.Name, refreshLibrary: false } }).then(() => removed.push(`library ${f.Name}`), () => undefined)
    }
    const keys = await api.request<{ Items?: { AccessToken: string; AppName: string }[] }>('GET', '/Auth/Keys')
    for (const k of keys.Items ?? []) {
      if (!k.AppName.startsWith(E2E_PREFIX)) continue
      await api.request('DELETE', `/Auth/Keys/${k.AccessToken}`).then(() => removed.push(`api key ${k.AppName}`), () => undefined)
    }
  } finally {
    await api.dispose()
  }
  return removed
}
