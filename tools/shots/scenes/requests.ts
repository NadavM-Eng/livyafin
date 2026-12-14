// Request content's scenes: Seerr is answered from invented fixtures in the browser (no request ever reaches Seerr), one scene per R-* board state, plus the drawer entry and the search page's way in.
import type { Page } from '@playwright/test'
import {
  FIXTURE_USER_ID,
  fixtureMovie,
  fixtureMyRequests,
  fixturePoster,
  fixtureSearch,
  fixtureTv,
} from '../requestFixtures.ts'
import { routeFixturePosters, seerrInBrowser } from '../seerrInBrowser.ts'
import type { Scene, SceneCtx } from '../types.ts'


/** Seerr permission bits: REQUEST (films and shows), REQUEST_4K. */
const REQUEST = 32
const REQUEST_4K = 1024

interface Setup {
  permissions?: number
  fourK?: boolean
  quota?: 'none' | 'left' | 'used'
  search?: 'ok' | 'error' | 'loading'
  requests?: 'some' | 'none'
  post?: 'ok' | 'fail'
  /** The scene is not on the Request content page (the search page's way in). */
  elsewhere?: boolean
}

const QUOTA = {
  none: { movie: { used: 2, restricted: false }, tv: { used: 1, restricted: false } },
  left: { movie: { days: 7, limit: 5, used: 2, remaining: 3, restricted: false }, tv: { days: 7, limit: 10, used: 4, remaining: 6, restricted: false } },
  used: { movie: { days: 7, limit: 2, used: 2, remaining: 0, restricted: true }, tv: { days: 7, limit: 4, used: 4, remaining: 0, restricted: true } },
}

/** Answers Seerr in the browser (and the fixtures' posters), then reloads so the page sees it. */
async function setUp(page: Page, ctx: SceneCtx, s: Setup) {
  const lang = ctx.lang
  const settings = { initialized: true, applicationTitle: 'Seerr', movie4kEnabled: !!s.fourK, series4kEnabled: !!s.fourK, partialRequestsEnabled: true, cacheImages: false }
  await routeFixturePosters(page)
  // the fixtures' library titles (made-up Jellyfin ids: the tmdb id zero-padded) get the same pictures
  await page.route(/\/Items\/0{28}900\d\/Images\//, (r) =>
    r.fulfill({ status: 200, contentType: 'image/svg+xml', body: fixturePoster(`fixture-${Number(/Items\/0*(\d+)\//.exec(r.request().url())![1])}`) }),
  )
  await seerrInBrowser(page, ({ method, path, query }) => {
    if (path === '/settings/public') return { json: settings }
    if (path === '/auth/me') return { json: { id: FIXTURE_USER_ID, displayName: 'test', permissions: s.permissions ?? REQUEST | (s.fourK ? REQUEST_4K : 0) } }
    if (path === `/user/${FIXTURE_USER_ID}/quota`) return { json: QUOTA[s.quota ?? 'none'] }
    if (path === '/search') {
      if (s.search === 'loading') return 'hang' // never answered: the loading rows stay
      if (s.search === 'error') return { status: 502, json: { code: 'seerr_unavailable', message: 'Request content is not available right now' } }
      const q = query.get('query') ?? ''
      if (/nite|salt|תוכנית/.test(q)) return { json: { page: 1, totalPages: 0, totalResults: 0, results: [] } }
      const results = fixtureSearch(lang)
      return { json: { page: 1, totalPages: 1, totalResults: results.length, results } }
    }
    if (path === '/request' && method === 'GET') {
      const results = s.requests === 'none' ? [] : fixtureMyRequests()
      return { json: { pageInfo: { page: 1, pages: 1, results: results.length }, results } }
    }
    if (path === '/request' && method === 'POST') {
      if (s.post === 'fail') return { status: 502, json: { code: 'seerr_unavailable', message: 'Request content is not available right now' } }
      return { status: 201, json: { id: 999001, status: 1, createdAt: new Date().toISOString() } }
    }
    if (/^\/request\/\d+$/.test(path) && method === 'DELETE') return { status: 204 }
    const tv = /^\/tv\/(\d+)$/.exec(path)
    if (tv) return { json: fixtureTv(Number(tv[1]), lang) ?? { id: Number(tv[1]), seasons: [] } }
    const movie = /^\/movie\/(\d+)$/.exec(path)
    if (movie) return { json: fixtureMovie(Number(movie[1]), lang) ?? { id: Number(movie[1]) } }
    return { json: {} }
  })
  await page.reload()
  if (s.elsewhere) return
  await page.locator('[data-requests-page] [data-request-state], [data-requests-page] [data-request-list]').first().waitFor({ timeout: 15000 })
  if (s.search === 'loading') await page.waitForTimeout(400)
}

type Then = (page: Page, ctx: SceneCtx) => Promise<void>

const scene = (name: string, path: string, s: Setup = {}, then?: Then, extra: Partial<Scene> = {}): Scene => ({
  name,
  group: 'requests',
  path,
  prepare: async (page, ctx) => {
    await setUp(page, ctx, s)
    if (then) await then(page, ctx)
  },
  fullPage: true,
  allow: [/\/wh-api\/seerr\//, /image\.tmdb\.org/, /JellyfinEnhanced/],
  ...extra,
})

const row = (page: Page, tmdbId: number, type: 'movie' | 'tv') => page.locator(`[data-request-row="${type}:${tmdbId}"]`).first()

/** Pop-ups and the notice are taken at window size (a full-page picture resizes the window and closes them). */
const atWindow: Partial<Scene> = { fullPage: false }

/** The Hebrew run types the board's Hebrew word into the field. */
async function hebrewQuery(page: Page, ctx: SceneCtx) {
  if (ctx.lang !== 'he') return
  await page.locator('[data-request-search] input').fill('נמל')
  await page.waitForTimeout(500)
  await page.locator('[data-request-list="results"]:not([aria-busy])').waitFor()
}

export const requestScenes: Scene[] = [
  // R-Home / R-Rtl-Home / R-Rtl-Phone-Home
  scene('requests-home', '/requests', { quota: 'left' }),
  // R-Search / R-Rtl-Search / R-Phone-Search / R-Rtl-Phone-Search
  scene('requests-search', '/requests?q=harbor', { quota: 'left' }, async (page, ctx) => {
    await hebrewQuery(page, ctx)
    await row(page, 9002, 'tv').locator('[data-request-action]').hover()
  }),
  // R-Show / R-Rtl-Show / R-Phone-Show: the seasons dialog (a bottom sheet on phones)
  scene('requests-seasons', '/requests?q=harbor', { quota: 'left', fourK: true }, async (page, ctx) => {
    await hebrewQuery(page, ctx)
    await row(page, 9007, 'tv').locator('[data-request-action="requestMore"]').click()
    await page.locator('[data-request-season="3"]').click()
    await page.locator('[data-request-season="4"]').click()
    await page.locator('[data-request-season="3"]').hover()
  }, atWindow),
  // R-Film, steps 1-2: one press, the row changes, the notice with Undo
  scene('requests-film-sent', '/requests?q=harbor', {}, async (page) => {
    await row(page, 9001, 'movie').locator('[data-request-action="request"]').click()
    await page.locator('[data-request-notice="done"]').waitFor()
  }, atWindow),
  // R-Film, step 3: with 4K rights the button opens a two-item menu
  scene('requests-film-4k', '/requests?q=harbor', { fourK: true }, async (page) => {
    await row(page, 9001, 'movie').locator('[data-request-action="request"]').click()
    await page.locator('[data-request-menu="4k"]').hover()
  }, atWindow),
  // R-Film, "Request failed"
  scene('requests-film-failed', '/requests?q=harbor', { post: 'fail' }, async (page) => {
    await row(page, 9001, 'movie').locator('[data-request-action="request"]').click()
    await page.locator('[data-request-notice="failed"]').waitFor()
  }, atWindow),
  // R-States
  scene('requests-no-rights', '/requests?q=harbor', { permissions: 0 }),
  scene('requests-limit', '/requests?q=harbor', { quota: 'used' }, async (page) => {
    await row(page, 9001, 'movie').locator('[data-request-action="request"]').hover()
  }, atWindow),
  scene('requests-nothing-found', '/requests?q=harbr%20nite', {}, undefined, { allowEmpty: true }),
  scene('requests-error', '/requests?q=harbor', { search: 'error' }, undefined, { allowEmpty: true }),
  scene('requests-loading', '/requests?q=harbor', { search: 'loading' }, undefined, { allowEmpty: true }),
  scene('requests-empty', '/requests', { requests: 'none' }, undefined, { allowEmpty: true }),
  // R-Entry 1: the drawer item after Calendar
  scene('requests-drawer', '/requests', {}, async (page) => {
    const item = page.locator('[data-drawer-id="a_requests"]').first()
    await item.hover()
  }, { ...atWindow, viewports: ['desktop', 'wide', 'laptop'] }),
  // R-Entry 2: the search page offers Request content when the library has nothing
  scene('requests-from-search', '/search?q=salt%20season', { elsewhere: true }, async (page) => {
    await page.locator('[data-request-from-search]').first().waitFor({ timeout: 15000 })
  }, { allowEmpty: true }),
]
