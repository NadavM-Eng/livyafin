// The reload for a new release: once, never again within the guard time, and its own failure messages recognised.
import { beforeEach, expect, it, vi } from 'vitest'

class MemoryStorage {
  data = new Map<string, string>()
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => void this.data.set(k, v)
}

// the module keeps "a reload is under way" for the page's life: a fresh copy for each case
const load = async () => {
  vi.resetModules()
  return import('./staleRelease')
}

let storage: MemoryStorage
beforeEach(() => {
  storage = new MemoryStorage()
})

it('reloads once, says so while that reload is under way, and does not reload again within 10 seconds', async () => {
  const reload = vi.fn()
  const first = await load()
  expect(first.reloadForNewRelease(100_000, storage as unknown as Storage, reload)).toBe(true)
  expect(first.reloadForNewRelease(100_001, storage as unknown as Storage, reload)).toBe(true)
  expect(reload).toHaveBeenCalledTimes(1)
  // the reloaded page fails again at once: the error shows, no loop
  const again = await load()
  expect(again.reloadForNewRelease(105_000, storage as unknown as Storage, reload)).toBe(false)
  expect(reload).toHaveBeenCalledTimes(1)
  // a later release, long after: it reloads again
  const later = await load()
  expect(later.reloadForNewRelease(200_000, storage as unknown as Storage, reload)).toBe(true)
  expect(reload).toHaveBeenCalledTimes(2)
})

it('recognises a missing lazy script or stylesheet in each engine, and nothing else', async () => {
  const { isStaleAssetError } = await load()
  expect(isStaleAssetError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/QuickConnectPage-DSWmZ7zV.js'))).toBe(true)
  expect(isStaleAssetError(new TypeError('error loading dynamically imported module: https://x/assets/a.js'))).toBe(true)
  expect(isStaleAssetError(new TypeError('Importing a module script failed.'))).toBe(true)
  expect(isStaleAssetError(new Error('Unable to preload CSS for https://x/assets/a.css'))).toBe(true)
  expect(isStaleAssetError(new Error('Request failed with status code 500'))).toBe(false)
  expect(isStaleAssetError('Failed to fetch dynamically imported module')).toBe(false)
})
