// Identify and Replace all with the Shoko safeguards (owner, d12b) on the throwaway server, which has no Shokofin: a title not from Shoko works exactly as before and nothing ever asks /Shokofin; a locked title is refused Identify; a Shoko title (the title's answer edited in the browser) gets the note, and Shokofin's 502 the warning, while its 404 lets Identify go ahead. Apply and Refresh answers are MOCKED, so no title changes.
import type { Page } from '@playwright/test'
import { TAG, expect, test } from '../fixtures'

interface Item {
  Id: string
  Name: string
}

const RESULT = [{ Name: 'Sample Match', ProductionYear: 2001, SearchProviderName: 'TheMovieDb', ProviderIds: { Tmdb: '1' } }]

/** Counts every /Shokofin request; answers search with one result and Apply and Refresh with 204, so nothing changes on the server. */
async function watch(page: Page) {
  const shokofin: string[] = []
  const applied: string[] = []
  const refreshed: string[] = []
  page.on('request', (r) => {
    if (/\/Shokofin\//i.test(new URL(r.url()).pathname)) shokofin.push(r.url())
  })
  await page.route(/\/Items\/RemoteSearch\/(Movie|Series)$/, (route) => route.fulfill({ json: RESULT }))
  await page.route(/\/Items\/RemoteSearch\/Apply\//, async (route) => {
    applied.push(route.request().method())
    await route.fulfill({ status: 204, body: '' })
  })
  await page.route(/\/Items\/[0-9a-f]{32}\/Refresh\?/, async (route) => {
    refreshed.push(new URL(route.request().url()).search)
    await route.fulfill({ status: 204, body: '' })
  })
  return { shokofin, applied, refreshed }
}

/** Edits the editor's read of the title (GET /Items/{id}?userId=…) in the browser. */
async function editTitle(page: Page, id: string, change: Record<string, unknown>) {
  await page.route(new RegExp(`/Items/${id}\\?`), async (route) => {
    const res = await route.fetch()
    await route.fulfill({ response: res, json: { ...(await res.json()), ...change } })
  })
}

async function firstMovie(adminApi: { request: <T>(m: 'GET', p: string) => Promise<T> }): Promise<Item> {
  const users = await adminApi.request<{ Id: string; Policy?: { IsAdministrator?: boolean } }[]>('GET', '/Users')
  const uid = users.find((u) => u.Policy?.IsAdministrator)!.Id
  return (await adminApi.request<{ Items: Item[] }>('GET', `/Items?userId=${uid}&recursive=true&includeItemTypes=Movie&limit=1&sortBy=SortName`)).Items[0]!
}

async function pickMatch(page: Page, id: string) {
  await page.goto(`/item/${id}/edit?tab=identify`)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('button', { name: 'Select', exact: true }).first().click()
}

test.describe('Identify and Replace all with the Shoko safeguards', () => {
  test('a title not from Shoko: Identify and Replace all as before, and nothing asks Shokofin', { tag: [TAG.admin] }, async ({ page, adminApi }) => {
    const movie = await firstMovie(adminApi)
    const seen = await watch(page)
    await page.goto(`/item/${movie.Id}`)
    await page.getByRole('button', { name: /^more/i }).first().click()
    await expect(page.getByText('Refresh metadata…', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')

    await pickMatch(page, movie.Id)
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Apply this match?')).toBeVisible()
    await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect.poll(() => seen.applied).toEqual(['POST'])

    await page.goto(`/item/${movie.Id}/edit?tab=manage`)
    await page.getByRole('button', { name: 'Refresh…', exact: true }).click()
    await page.locator('[data-refresh-dialog] [role=radio]').nth(2).click()
    await page.locator('[data-refresh-dialog]').getByRole('button', { name: 'Refresh', exact: true }).click()
    await expect.poll(() => seen.refreshed.length).toBe(1)
    expect(seen.refreshed[0]).toContain('replaceAllMetadata=true')
    expect(seen.shokofin).toEqual([])
  })

  test('a locked title is refused Identify, as Jellyfin 12 does', { tag: [TAG.admin] }, async ({ page, adminApi }) => {
    const movie = await firstMovie(adminApi)
    await editTitle(page, movie.Id, { LockData: true })
    await page.goto(`/item/${movie.Id}/edit?tab=identify`)
    await expect(page.getByText("This title is locked, so Identify can't change it.")).toBeVisible()
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toHaveCount(0)
  })

  test('a Shoko title: the note first; Shokofin 502 warns and holds, 404 goes ahead', { tag: [TAG.admin] }, async ({ page, adminApi, guard }) => {
    guard.allow(/http (502|404) GET .*\/Shokofin\/Host\/Version/, 'the test answers Shokofin as down, then as missing')
    const movie = await firstMovie(adminApi)
    const seen = await watch(page)
    await editTitle(page, movie.Id, { ProviderIds: { 'Shoko Series': '412' } })
    let shokoStatus = 502
    await page.route(/\/Shokofin\/Host\/Version$/, (route) => route.fulfill({ status: shokoStatus, body: '' }))

    await pickMatch(page, movie.Id)
    const note = page.getByRole('dialog')
    await expect(note.getByText(`Identify "${movie.Name}"?`)).toBeVisible()
    await note.getByRole('button', { name: 'Identify anyway' }).click()
    const warning = page.getByRole('dialog')
    await expect(warning.getByText("Shoko isn't running")).toBeVisible()
    await warning.getByRole('button', { name: 'Cancel' }).click()
    expect(seen.applied).toEqual([])

    shokoStatus = 404
    await page.getByRole('button', { name: 'Select', exact: true }).first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Identify anyway' }).click()
    await expect.poll(() => seen.applied).toEqual(['POST'])
    await expect(page.getByText("Shoko isn't running")).toHaveCount(0)
    expect(seen.shokofin).toHaveLength(2)
  })
})
