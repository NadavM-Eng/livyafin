// Request content's search through our real server (the dev stack) to the Seerr stand-in, which refuses a query Seerr's validator would: a two-word search finds its title (a space must reach Seerr as %20, never a bare "+").
import { TAG, expect, test } from '../fixtures'
import { freshDevStack } from '../fixtures/devStack'
import { STAND_IN_FOUND_FILM } from '../../server/seerrAccess/seerrStandIn.ts'

test('Request content: a search with a space finds its title through our server', { tag: [TAG.admin] }, async ({ app, page, adminApi, guard }) => {
  guard.allow(/^http 404 GET \S+\/wh-api\/seerr\/request(\?\S*)?$/, 'the stand-in has no list of requests')
  // this run's administrator is the stand-in Seerr's owner, who may request
  await freshDevStack(page, adminApi)
  await app.goto('/requests')
  await app.setPreference('userInterfaceLanguage', null)
  await app.goto('/requests?q=harbor%20of%20glass')
  const row = page.locator(`[data-request-row="movie:${STAND_IN_FOUND_FILM}"]`)
  await expect(row).toBeVisible({ timeout: 20_000 })
  // the stand-in titles its film with the query as Seerr decoded it
  await expect(row).toContainText('harbor of glass')
  await page.screenshot({ path: test.info().outputPath('requests-search.png') })
})
