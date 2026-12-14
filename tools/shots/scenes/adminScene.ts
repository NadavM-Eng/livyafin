// The one way an admin-panel scene is built (every admin scene is admin-only, on the throwaway server, ready when the page has its h1), and the fake-id helper the admin scenes share.
import type { Scene } from '../types.ts'

/** An admin scene, a full-page picture unless `fullPage` is false; `extra` adds fields (`compareOnly`, `animations`). */
export function adminScene(name: string, path: string, prepare?: Scene['prepare'], fullPage = true, extra: Partial<Scene> = {}): Scene {
  return { name, group: 'admin', path, adminOnly: true, servers: ['test'], waitFor: 'h1', ...(prepare ? { prepare } : {}), fullPage, ...extra }
}

/** The number as 31 hex digits (a fake id's tail). */
export const hex = (n: number, len = 31) => n.toString(16).padStart(len, '0').slice(-len)
