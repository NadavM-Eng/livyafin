// Helpers several specs share: the test server's Movies library, window-error collection and the synthetic big-library route.
import type { Page, Route } from '@playwright/test'
import type { JellyfinApi } from './api'

export async function moviesLibrary(api: JellyfinApi) {
  const lib = (await api.userViews()).find((v) => v.Name === 'Movies' && v.CollectionType === 'movies')
  if (!lib) throw new Error('e2e: the test server has no "Movies" library')
  return lib
}

/** Collects `error` events on window (the ResizeObserver loop error is one, without an Error object, so no `pageerror`). */
export async function collectWindowErrors(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __errors: string[] }
    w.__errors = []
    window.addEventListener('error', (e) => w.__errors.push(e.message || String(e.error)), true)
  })
  return () => page.evaluate(() => (window as unknown as { __errors: string[] }).__errors)
}

/**
 * Serves the Movies library grid as `total()` synthetic movies without images (row heights depend on nothing else).
 * Ids and names start with `prefix` ("Paged 000"); `starts` records the page offsets asked for.
 */
export async function mockLibrary(page: Page, libraryId: string, total: () => number, opts: { idBase: string; prefix: string; starts?: number[] }) {
  await page.route(
    (u) => u.pathname.endsWith('/Items') && u.searchParams.get('parentId') === libraryId && u.searchParams.get('includeItemTypes') === 'Movie',
    async (route: Route) => {
      const u = new URL(route.request().url())
      const start = Number(u.searchParams.get('startIndex') ?? 0)
      const limit = Number(u.searchParams.get('limit') ?? 100)
      opts.starts?.push(start)
      const items = Array.from({ length: Math.max(0, Math.min(limit, total() - start)) }, (_, i) => {
        const n = start + i
        return { Id: `${opts.idBase}${String(n).padStart(4, '0')}`, Name: `${opts.prefix} ${String(n).padStart(3, '0')}`, Type: 'Movie', ImageTags: {}, UserData: {} }
      })
      await route.fulfill({ json: { Items: items, TotalRecordCount: u.searchParams.get('enableTotalRecordCount') === 'true' ? total() : 0, StartIndex: start } })
    },
  )
}
