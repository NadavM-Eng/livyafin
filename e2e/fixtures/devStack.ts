// The dev server's own stack (tools/dev-stack/vite.ts): our real sign-up, no-password list and Request content routes on this run's throwaway Jellyfin and a Seerr stand-in; a page opts in, a test sets their state.
import type { Page } from '@playwright/test'
import type { AdminApi } from './adminApi'
import { DEV_LOGIN_SERVER, E2E_BASE_URL } from './env'

/** One of the stack's controls (POST /__dev/stack); see tools/dev-stack/vite.ts for the operations. */
export async function devStack<T = { ok: true }>(op: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${E2E_BASE_URL}/__dev/stack`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, ...body }) })
  if (!res.ok) throw new Error(`dev stack ${op}: HTTP ${res.status} ${await res.text()}`)
  return (await res.json()) as T
}

/**
 * Starts the stack over (sign-up as `signup` says; Seerr connected with a key set in the panel, this run's administrator
 * as its owner, nobody else in it)
 * and opts the page in. Takes `adminApi` so the test holds the admin lock: the dev server has one stack for every test.
 */
export async function freshDevStack(page: Page, adminApi: AdminApi, signup: { fixtures?: boolean; settings?: Record<string, unknown> } = {}): Promise<void> {
  // the made-up decisions and leases name this run's administrator, as the page is signed in
  await devStack('reset', { server: DEV_LOGIN_SERVER, adminId: adminApi.userId, ...signup })
  // /config.json then switches sign-up, Request content and the no-password list on for this page
  await page.context().addCookies([{ name: 'wh-dev-stack', value: '1', url: E2E_BASE_URL }])
}

/** One of our routes, called as a browser of this run would. */
export function stackRoute(path: string, body: unknown, authorization?: string): Promise<Response> {
  return fetch(`${E2E_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(authorization ? { authorization } : {}) },
    body: JSON.stringify(body),
  })
}
