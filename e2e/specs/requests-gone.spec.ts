// A title Seerr still calls "in your library" after its Jellyfin item is gone: Request content and Discover show it as no longer in the library with Request (never Play), a film Jellyfin has keeps Play, and Seerr's refusal is explained. Seerr is a stand-in answered in the browser; Jellyfin is the throwaway server.
import type { Page } from '@playwright/test'
import { TAG, expect, test } from '../fixtures'
import { seerrInBrowser } from '../../tools/shots/seerrInBrowser.ts'

const ME = 5
const HERE = 9100001
const GONE = 9100002
/** A Jellyfin id the throwaway server never had. */
const MISSING_ID = 'feedfacefeedfacefeedfacefeedface'


/** Seerr as a stand-in: one film still in the library, one whose Jellyfin item is gone (and an old completed request for it). */
async function standInSeerr(page: Page, presentId: string) {
  const media = (tmdbId: number, jellyfinMediaId: string) => ({ id: tmdbId - 9100000, tmdbId, status: 5, jellyfinMediaId, requests: [] as unknown[] })
  const film = (tmdbId: number, title: string, jf: string) => ({ id: tmdbId, mediaType: 'movie', title, releaseDate: '2019-05-01', overview: '', posterPath: null, backdropPath: null, mediaInfo: media(tmdbId, jf) })
  const oldRequest = { id: 41, status: 5, type: 'movie', is4k: false, createdAt: '2025-03-01T10:00:00.000Z', requestedBy: { id: ME }, media: media(GONE, MISSING_ID) }
  const posts: string[] = []
  const { blocked } = await seerrInBrowser(page, ({ method, path, body }) => {
    if (method === 'POST' && path === '/request') {
      posts.push(body ?? '')
      // our server passes Seerr's own refusal on (server/seerrAccess/viewerRoutes.ts)
      return { status: 409, json: { message: 'Request for this media already exists.' } }
    }
    if (method !== 'GET') return { json: {} }
    if (path === '/settings/public') return { json: { initialized: true, partialRequestsEnabled: true, applicationTitle: 'Stand-in' } }
    if (path === '/auth/me') return { json: { id: ME, displayName: 'Viewer', permissions: 32 } }
    if (path === '/search') return { json: { page: 1, totalPages: 1, totalResults: 2, results: [film(HERE, 'Harbor at Night', presentId), film(GONE, 'The Paper Lantern', MISSING_ID)] } }
    if (path === '/request') return { json: { pageInfo: { pages: 1, page: 1, results: 1 }, results: [oldRequest] } }
    if (path === `/movie/${GONE}`) return { json: { ...film(GONE, 'The Paper Lantern', MISSING_ID), credits: { cast: [], crew: [] }, mediaInfo: { ...media(GONE, MISSING_ID), requests: [oldRequest] } } }
    if (path === `/movie/${HERE}`) return { json: { ...film(HERE, 'Harbor at Night', presentId), credits: { cast: [], crew: [] } } }
    if (/\/(similar|recommendations)$/.test(path)) return { json: { page: 1, totalPages: 0, totalResults: 0, results: [] } }
    if (/^\/user\/\d+\/quota$/.test(path)) return { json: {} }
    return undefined
  })
  return { posts, blocked }
}

test('a title gone from Jellyfin shows as not in the library, with Request; one still there keeps Play', { tag: [TAG.desktop] }, async ({ page, app, api, guard }) => {
  guard.allow(/^http 409 POST \S+\/wh-api\/seerr\/request$/, 'the stand-in refuses the request on purpose (409)')
  guard.allow(/^http 404 GET \S+\/wh-api\/seerr\//, 'the stand-in answers only what these pages need')
  const present = (await api.items({ includeItemTypes: 'Movie', recursive: true, limit: 1 }))[0]
  test.skip(!present?.Id, 'the throwaway server has no film')
  const { posts, blocked } = await standInSeerr(page, present!.Id!.replace(/-/g, ''))

  // search results: Play for the film Jellyfin has, "No longer in the library" and Request for the gone one
  await app.goto('/requests?q=night')
  const here = page.locator(`[data-request-row="movie:${HERE}"]`)
  const gone = page.locator(`[data-request-row="movie:${GONE}"]`)
  await expect(here.locator('[data-request-action="play"]')).toBeVisible({ timeout: 20_000 })
  await expect(here.locator('[data-request-status="library"]')).toBeVisible()
  await expect(gone.locator('[data-request-status="gone"]')).toBeVisible()
  await expect(gone.locator('[data-request-action="play"]')).toHaveCount(0)

  // Seerr refuses (someone's request is open): the notice says why, with no pointless Try again
  await gone.locator('[data-request-action="request"]').click()
  const notice = page.locator('[data-request-notice="failed"]')
  await expect(notice.locator('[data-request-refusal="exists"]')).toBeVisible()
  await expect(notice.locator('[data-request-retry]')).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('requests-gone.png') })
  expect(posts).toHaveLength(1)
  expect(JSON.parse(posts[0])).toMatchObject({ mediaType: 'movie', mediaId: GONE })

  // "Your requests": the old completed request of the gone film offers Request again
  await app.goto('/requests')
  const mine = page.locator(`[data-request-row="movie:${GONE}"]`)
  await expect(mine.locator('[data-request-status="gone"]')).toBeVisible({ timeout: 20_000 })
  await expect(mine.locator('[data-request-action="request"]')).toBeVisible()
  // no limits set (Seerr answers the quota with none): no quota line at all
  await expect(page.locator('[data-request-quota]')).toHaveCount(0)

  // Discover's page of the gone film: Request, not "Go to"
  await app.goto(`/discover/movie/${GONE}`)
  await expect(page.getByRole('button', { name: /^request$/i }).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('link', { name: /^go to$/i })).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('discover-gone.png') })
  // nothing went to Seerr itself
  expect(blocked).toEqual([])
})
