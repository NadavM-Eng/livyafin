// Help guides and history: leaving a guide (Close, Done, Escape, browser Back) returns to the Help list it was opened
// from without leaving the guide behind, so Back from the list returns where Help was opened (Home, the sign-in page).
import type { Page } from '@playwright/test'
import { SIGNED_OUT, TAG, expect, test } from '../fixtures'
import type { App } from '../fixtures/app'
import { addServer, userList } from '../flows/setup'

/** React Router's history index: one per page visited, so a guide left behind shows as an extra one. */
const historyIdx = (page: Page) => page.evaluate(() => (history.state as { idx?: number } | null)?.idx)
const at = (page: Page, path: string) => expect(page).toHaveURL((u) => u.pathname + u.search === path)

/** From the Help list: the first guide that opens, then one step on (the steps replace each other in the history). */
async function openGuide(app: App) {
  const { page } = app
  const tile = page.locator('[data-help-open]').first()
  const id = await tile.getAttribute('data-help-open')
  await app.activate(tile)
  const guide = page.locator(`[data-help-guide="${id}"]`)
  await expect(guide).toHaveAttribute('data-help-step', '1')
  await app.activate(page.locator('[data-help-next]'))
  await expect(guide).toHaveAttribute('data-help-step', '2')
}

type Exit = 'close' | 'done' | 'escape' | 'back'

async function leaveGuide(app: App, exit: Exit) {
  const { page } = app
  const next = page.locator('[data-help-next]')
  if (exit === 'close') await app.activate(page.locator('[data-help-close]'))
  else if (exit === 'escape') await page.keyboard.press('Escape')
  else if (exit === 'back') await page.goBack()
  else {
    for (let i = 0; i < 20 && !(await next.textContent())?.includes('Done'); i++) {
      const step = await page.locator('[data-help-guide]').getAttribute('data-help-step')
      await app.activate(next)
      await expect(page.locator('[data-help-guide]')).not.toHaveAttribute('data-help-step', step!)
    }
    await app.activate(next)
  }
}

test('every way out of a guide returns to the list, and Back from the list returns Home', { tag: [TAG.desktop] }, async ({ page, app }) => {
  await app.goto('/')
  await app.expectHome()
  expect(await historyIdx(page)).toBe(0)
  const openHelp = async () => {
    await app.drawer.hover()
    await app.drawer.locator('[data-drawer-id="help"]').click()
    await at(page, '/help')
  }

  for (const exit of ['close', 'done', 'escape', 'back'] as const) {
    await openHelp()
    await openGuide(app)
    await leaveGuide(app, exit)
    await expect(page.locator('[data-help-list]'), exit).toBeVisible()
    await at(page, '/help')
    expect(await historyIdx(page), `${exit}: the list is the entry below the guide, not a new one`).toBe(1)
    await page.goBack()
    await app.expectHome()
    await at(page, '/')
  }

  // the list's own Back arrow, after a guide: Home, not the guide again (it went round in circles)
  await openHelp()
  await openGuide(app)
  await leaveGuide(app, 'close')
  await app.activate(page.locator('[data-help-leave]'))
  await app.expectHome()
  expect(await historyIdx(page)).toBe(0)
})

test.describe('signed out', () => {
  test.use(SIGNED_OUT)

  test('Help opened from the sign-in page returns there after a guide', { tag: [TAG.desktop] }, async ({ page, app }) => {
    await app.goto('/')
    await addServer(app)
    await expect(page).toHaveURL(/\/setup\/users$/)
    const signIn = await historyIdx(page)

    await app.activate(page.locator('[data-help-link]'))
    await at(page, '/help?from=signin')
    await openGuide(app)
    await leaveGuide(app, 'close')
    await at(page, '/help?from=signin')
    expect(await historyIdx(page)).toBe(signIn! + 1)
    await app.activate(page.locator('[data-help-leave]'))
    await expect(userList(page)).toBeVisible()
    await expect(page).toHaveURL(/\/setup\/users$/)
  })
})
