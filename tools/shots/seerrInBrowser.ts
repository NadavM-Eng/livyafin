// Request content answered inside the browser, for the e2e specs and the screenshot scenes: config.json says our server has Seerr, every /wh-api/seerr call gets the test's own answer, and any call to Seerr's API through the old proxy or to the real Seerr is refused and recorded (security, 2026-12-11).
import type { Page, Route } from '@playwright/test'
import { readEnvLocal } from '../lib/env.ts'
import { fixtureMovie, fixtureMyRequests, fixturePoster, fixtureSearch, fixtureTv } from './requestFixtures.ts'

/** One Seerr call as the app sends it to our server: `path` is Seerr's own (`/auth/me`, `/request`…). */
export interface SeerrCall {
  method: string
  path: string
  query: URLSearchParams
  body: string | null
}

/** JSON with a status (200 if none; 204 sends no body), `'hang'` (never answered: a loading state stays), or nothing (404). */
export type SeerrAnswer = { status?: number; json?: unknown } | 'hang' | undefined

/** The real Seerr of this machine (DEV_SEERR_URL), from the environment or .env.local; never printed. */
function realSeerrOrigin(): string | null {
  const raw = process.env.DEV_SEERR_URL || readEnvLocal().DEV_SEERR_URL
  try {
    return raw ? new URL(raw).origin : null
  } catch {
    return null
  }
}

/** What a person who never asked for request access gets from GET /wh-api/seerr-access/mine (the browse-only note). */
const NEVER_ASKED = { state: 'none', reason: null, at: null, canAskAgainAt: null, ownerNote: null }

/**
 * Sets the routes on `page`; load or reload the page afterwards (config.json is read at start). Returns the Seerr calls
 * the page made, and the requests that were refused because they would have reached Seerr itself: a test fails on
 * those through its request-failed check (net::ERR_BLOCKED_BY_CLIENT).
 */
export async function seerrInBrowser(page: Page, answer: (call: SeerrCall) => SeerrAnswer | Promise<SeerrAnswer>): Promise<{ calls: SeerrCall[]; blocked: string[] }> {
  const calls: SeerrCall[] = []
  const blocked: string[] = []
  const real = realSeerrOrigin()
  // a missing answer must never fall through to the real Seerr
  await page.route(
    (u) => u.pathname.startsWith('/seerr-proxy/api/') || u.origin === real,
    (route) => {
      blocked.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
      return route.abort('blockedbyclient')
    },
  )
  await page.route('**/config.json', async (route) => {
    const res = await route.fetch()
    const config = (await res.json().catch(() => ({}))) as Record<string, unknown>
    await route.fulfill({ response: res, json: { ...config, seerrServer: true } })
  })
  await page.route(
    (u) => u.pathname === '/wh-api/seerr-access/mine',
    (route) => (route.request().method() === 'GET' ? route.fulfill({ json: NEVER_ASKED }) : route.fulfill({ status: 404, json: { code: 'not_found' } })),
  )
  await page.route(
    (u) => u.pathname.startsWith('/wh-api/seerr/'),
    async (route: Route) => {
      const req = route.request()
      const url = new URL(req.url())
      const call = { method: req.method(), path: url.pathname.slice('/wh-api/seerr'.length), query: url.searchParams, body: req.postData() }
      calls.push(call)
      const a = await answer(call)
      if (a === 'hang') return
      if (!a) return route.fulfill({ status: 404, json: { code: 'not_found', message: 'Not found' } })
      if (a.status === 204) return route.fulfill({ status: 204, body: '' })
      return route.fulfill({ status: a.status ?? 200, json: a.json ?? {} })
    },
  )
  return { calls, blocked }
}

/** The invented titles' posters (requestFixtures.ts): a two-colour gradient, never a real picture. */
export async function routeFixturePosters(page: Page): Promise<void> {
  await page.route(/image\.tmdb\.org\/.*fixture-\d+/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: fixturePoster(r.request().url()) }))
}

/**
 * Discover on the invented titles, for a person who may request films and shows: every row lists them, a title page
 * is theirs, a request is accepted. Ratings and other people's pages are not answered (404).
 */
export function fixtureDiscover(lang: 'en' | 'he') {
  const titles = fixtureSearch(lang)
  // a films row lists films and a shows row shows; trending and search list both
  const paged = (path: string) => {
    const kind = /\/movies?(\/|$)/.test(path) ? 'movie' : /\/tv(\/|$)/.test(path) ? 'tv' : null
    const results = kind ? titles.filter((t) => t.mediaType === kind) : titles
    return { page: 1, totalPages: 1, totalResults: results.length, results }
  }
  const noCredits = { credits: { cast: [], crew: [] } }
  return ({ method, path }: SeerrCall): SeerrAnswer => {
    if (path === '/settings/public') return { json: { initialized: true, applicationTitle: 'Stand-in', partialRequestsEnabled: true } }
    if (path === '/auth/me') return { json: { id: 42, displayName: 'test', permissions: 32 } }
    if (path === '/request' && method === 'POST') return { status: 201, json: { id: 999001, status: 1, createdAt: '2026-01-01T00:00:00.000Z' } }
    if (path === '/request') {
      const results = fixtureMyRequests()
      return { json: { pageInfo: { page: 1, pages: 1, results: results.length }, results } }
    }
    if (/^\/user\/\d+\/quota$/.test(path)) return { json: {} }
    if (/^\/discover\/genreslider\//.test(path)) return { json: [] }
    if (path === '/search' || /^\/discover\//.test(path) || /\/(similar|recommendations)$/.test(path)) return { json: paged(path) }
    const movie = /^\/movie\/(\d+)$/.exec(path)
    const m = movie && fixtureMovie(Number(movie[1]), lang)
    if (m) return { json: { ...m, ...noCredits } }
    const tv = /^\/tv\/(\d+)$/.exec(path)
    const s = tv && fixtureTv(Number(tv[1]), lang)
    if (s) return { json: { ...s, ...noCredits } }
    return undefined
  }
}
