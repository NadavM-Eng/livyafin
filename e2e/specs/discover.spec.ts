// Discover (Seerr) on stand-in data answered in the browser: the drawer entry, the rows, a title page, and a request that is answered here and never reaches any Seerr (tools/shots/seerrInBrowser.ts refuses the real one); its notice offers Undo while the request waits, and none when it approved itself; the season picker with the specials and Seerr's season names.
import { TAG, expect, test } from '../fixtures'
import { fixtureDiscover, routeFixturePosters, seerrInBrowser, type SeerrAnswer, type SeerrCall } from '../../tools/shots/seerrInBrowser.ts'

/** "The Harbor at Night": invented, and not in the library, so Request is offered. */
const NIGHT = 9001
/** "Harbor Lights": an invented show with 4 seasons and 2 specials, none of them asked for. */
const LIGHTS = 9002

/** The invented titles, with Seerr's season names for Harbor Lights and its public settings changed by `settings`. */
function withSeasonNames(settings: Record<string, unknown> = {}) {
  const discover = fixtureDiscover('en')
  return (c: SeerrCall): SeerrAnswer => {
    const a = discover(c)
    if (!a || a === 'hang' || c.method !== 'GET') return a
    if (c.path === '/settings/public') return { ...a, json: { ...(a.json as object), ...settings } }
    if (c.path !== `/tv/${LIGHTS}`) return a
    const tv = a.json as { seasons: { seasonNumber: number }[] }
    const name = (n: number) => (n === 0 ? 'Specials' : n === 2 ? 'Book Two: Fog' : undefined)
    return { ...a, json: { ...tv, seasons: tv.seasons.map((s) => ({ ...s, name: name(s.seasonNumber) })) } }
  }
}

test('Discover: drawer entry, rows, a title page, and a request answered in the browser', { tag: [TAG.desktop] }, async ({ page, app, guard }) => {
  guard.allow(/^http 404 GET \S+\/wh-api\/seerr\//, 'the stand-in answers only what these pages need (ratings, other titles)')
  await routeFixturePosters(page)
  const { calls, blocked } = await seerrInBrowser(page, fixtureDiscover('en'))

  await app.goto('/')
  // the drawer lists Discover once Request content answers for this person
  await app.drawer.hover()
  const entry = app.drawer.getByRole('link', { name: 'Discover' })
  await expect(entry).toBeVisible()
  await entry.click()
  await expect(page).toHaveURL(/\/discover$/)
  await expect(page.locator('[data-focus-key^="discover:"]').first()).toBeVisible({ timeout: 20_000 })

  // the simple flow submits at once; the stand-in answers it
  await app.goto(`/discover/movie/${NIGHT}`)
  const request = page.getByRole('button', { name: /^request$/i }).first()
  await expect(request).toBeVisible({ timeout: 15_000 })
  await request.click()
  await expect.poll(() => calls.filter((c) => c.method === 'POST' && c.path === '/request').length).toBe(1)
  expect(JSON.parse(calls.find((c) => c.method === 'POST')!.body ?? '{}')).toMatchObject({ mediaType: 'movie', mediaId: NIGHT })
  // the request waits: its notice offers Undo
  await expect(page.locator('[data-request-notice="done"] [data-request-undo]')).toBeVisible()
  // nothing went to Seerr itself, and nothing but the request was written
  expect(blocked).toEqual([])
  expect(calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`)).toEqual(['POST /request'])
})

test('Discover: a request that approves itself is confirmed without Undo (Seerr 3.5.2 deletes only a waiting one)', { tag: [TAG.desktop] }, async ({ page, app, guard }) => {
  guard.allow(/^http 404 GET \S+\/wh-api\/seerr\//, 'the stand-in answers only what these pages need (ratings, other titles)')
  await routeFixturePosters(page)
  const discover = fixtureDiscover('en')
  // a person whose requests approve themselves: Seerr answers the new request as approved
  const approved = { status: 201, json: { id: 999002, status: 2, createdAt: '2026-01-01T00:00:00.000Z' } }
  const { blocked } = await seerrInBrowser(page, (c) => (c.method === 'POST' && c.path === '/request' ? approved : discover(c)))
  await app.goto(`/discover/movie/${NIGHT}`)
  await page.getByRole('button', { name: /^request$/i }).first().click()
  const notice = page.locator('[data-request-notice="done"]')
  await expect(notice).toBeVisible({ timeout: 15_000 })
  await expect(notice.locator('[data-request-undo]')).toHaveCount(0)
  expect(blocked).toEqual([])
})

test('Discover: the season picker lists the specials and the names Seerr sends; the specials go on their own tick', { tag: [TAG.desktop] }, async ({ page, app, guard }) => {
  guard.allow(/^http 404 GET \S+\/wh-api\/seerr\//, 'the stand-in answers only what these pages need (ratings, other titles)')
  await routeFixturePosters(page)
  const { calls, blocked } = await seerrInBrowser(page, withSeasonNames())
  await app.goto(`/discover/tv/${LIGHTS}`)
  await page.getByRole('button', { name: /^request$/i }).first().click()
  const dialog = page.locator(`[data-request-seasons="${LIGHTS}"]`)
  await expect(dialog).toBeVisible({ timeout: 15_000 })
  const specials = dialog.locator('[data-request-season="0"]')
  await expect(specials).toContainText('Specials')
  await expect(dialog.locator('[data-request-season="2"]')).toContainText('Book Two: Fog')
  // a season Seerr gives no name says its number
  await expect(dialog.locator('[data-request-season="1"]')).toContainText(/Season \u2066?1\u2069?/)
  // "All seasons" is the numbered seasons; the specials are ticked on their own
  await dialog.locator('[data-request-season="all"]').click()
  await expect(dialog.locator('[data-request-season="4"]')).toHaveAttribute('aria-checked', 'true')
  await expect(specials).toHaveAttribute('aria-checked', 'false')
  await specials.click()
  await expect(specials).toHaveAttribute('aria-checked', 'true')
  // the button counts the numbered seasons, as the show's "4 seasons" does, and names the specials
  await expect(dialog.locator('[data-request-action="seasons-submit"]')).toHaveText('Request 4 seasons and the specials')
  await page.screenshot({ path: test.info().outputPath('season-picker.png') })
  await dialog.locator('[data-request-action="seasons-submit"]').click()
  await expect.poll(() => calls.filter((c) => c.method === 'POST' && c.path === '/request').length).toBe(1)
  expect(JSON.parse(calls.find((c) => c.method === 'POST')!.body ?? '{}')).toMatchObject({ mediaType: 'tv', mediaId: LIGHTS, seasons: [0, 1, 2, 3, 4] })
  expect(blocked).toEqual([])
})

test('Discover: no Specials row when Seerr takes no request for them (its "Allow special episodes" is off)', { tag: [TAG.desktop] }, async ({ page, app, guard }) => {
  guard.allow(/^http 404 GET \S+\/wh-api\/seerr\//, 'the stand-in answers only what these pages need (ratings, other titles)')
  await routeFixturePosters(page)
  await seerrInBrowser(page, withSeasonNames({ enableSpecialEpisodes: false }))
  await app.goto(`/discover/tv/${LIGHTS}`)
  await page.getByRole('button', { name: /^request$/i }).first().click()
  const dialog = page.locator(`[data-request-seasons="${LIGHTS}"]`)
  await expect(dialog.locator('[data-request-season="1"]')).toBeVisible({ timeout: 15_000 })
  await expect(dialog.locator('[data-request-season="0"]')).toHaveCount(0)
  await expect(dialog.locator('[data-request-season="2"]')).toContainText('Book Two: Fog')
})
