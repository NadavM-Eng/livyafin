// Admin Plugins against the test server (boards PL-Installed, PL-Catalogue, PL-Plugin, PL-Settings-states, PL-Repositories, S-Plugins): the installed list and its row menu, the catalogue with an install from the official repository and one from a third-party repository (both answered in the browser: nothing is installed), a plugin's page with its sealed settings frame, raw settings and versions, the reinstall of a version number whose build for this server shares the installed one's number (Jellyfin 12 upgrade night; everything answered in the browser), and the repositories (changes discarded).
import type { Page } from '@playwright/test'
import type { AdminApi } from '../fixtures/adminApi'
import { TAG, expect, test } from '../fixtures'

const PLAYBACK_REPORTING = '5c53438191a343cb907a35aa02eb9d2c'
const TMDB = 'b8715ed16c4745289ad3f72deb539cd4'
const FAKE = 'ffffffffffffffffffffffffffffff01'
const FAKE_SECTIONS = 'ffffffffffffffffffffffffffffff02'
const INVENTED_REPO = { repositoryName: 'Invented testing', repositoryUrl: 'https://plugins.invented.example/manifest.json' }

/** The server's own "major.minor.0.0", the target ABI of a build made for it (10.11.0.0 or 12.4.0.0). */
async function serverAbi(adminApi: AdminApi): Promise<{ abi: string; short: string }> {
  const { Version } = await adminApi.request<{ Version: string }>('GET', '/System/Info/Public')
  const [major, minor] = Version.split('.')
  return { abi: `${major}.${minor}.0.0`, short: `${major}.${minor}` }
}

/** Tells the admin panel the server came back from its restart, as the socket reopening does (the restart itself was only answered here). */
async function serverBack(page: Page) {
  await page.evaluate(async () => {
    // the URL the page loaded the store from: a bare path could load a second, unbound copy (see app.setPreference)
    const loaded = performance
      .getEntriesByType('resource')
      .map((e) => new URL(e.name))
      .filter((u) => u.origin === location.origin && u.pathname === '/src/features/admin/api/liveStore.ts')
      .pop()
    const url = loaded ? loaded.pathname + loaded.search : '/src/features/admin/api/liveStore.ts'
    const mod = (await import(/* @vite-ignore */ url)) as { dispatchPower: (e: { type: 'socketUp' }) => void }
    mod.dispatchPower({ type: 'socketUp' })
  })
}

/** Installs are only asked for: the POST is answered here, and the installed list then shows the plugin waiting for a restart. */
async function fakeInstalls(page: Page, adminApi: AdminApi) {
  const realPlugins = await adminApi.request<{ Id: string }[]>('GET', '/Plugins')
  const realPackages = await adminApi.request<unknown[]>('GET', '/Packages')
  const { abi } = await serverAbi(adminApi)
  const sent: string[] = []
  const added = new Map<string, { Name: string; Version: string }>()
  await page.route(/\/Packages\/Installed\//, async (route) => {
    const u = new URL(route.request().url())
    sent.push(`${u.pathname} ${u.searchParams.get('version')} ${u.searchParams.get('repositoryUrl') ?? ''}`)
    added.set(u.searchParams.get('assemblyGuid') ?? '', { Name: decodeURIComponent(u.pathname.split('/').pop() ?? ''), Version: u.searchParams.get('version') ?? '' })
    await route.fulfill({ status: 204, body: '' })
  })
  await page.route(/\/Plugins(\?|$)/, async (route) => {
    if (route.request().method() !== 'GET' || added.size === 0) return route.fallback()
    const list = [...realPlugins]
    for (const [id, p] of added) list.push({ Id: id, Name: p.Name, Version: p.Version, Status: 'Restart', CanUninstall: true } as never)
    await route.fulfill({ json: list })
  })
  // a third-party package beside the official catalogue; its repository lists an older build of 1.0.0.0 before the one
  // made for this server (Jellyfin installs the first it can run)
  await page.route(/\/Packages(\?|$)/, async (route) => {
    const list = [...realPackages]
    list.push({
      name: 'Invented Extras',
      guid: FAKE,
      owner: 'community',
      category: 'General',
      description: 'An invented plugin for the test.',
      versions: [
        { version: '1.0.0.0', targetAbi: '10.9.0.0', ...INVENTED_REPO, sourceUrl: 'https://plugins.invented.example/x-10.9.zip' },
        { version: '1.0.0.0', targetAbi: abi, ...INVENTED_REPO, sourceUrl: 'https://plugins.invented.example/x.zip' },
      ],
    })
    await route.fulfill({ json: list })
  })
  return sent
}

test.describe('Plugins', () => {
  test('the installed list: states, built in, the row menu keeps Uninstall greyed for a built-in plugin', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
    const installed = await adminApi.request<{ Id: string }[]>('GET', '/Plugins')
    await app.goto('/admin/plugins')
    const root = app.pageRoot
    await expect(root.locator('[data-admin-tab="installed"]')).toHaveAttribute('aria-current', 'page')
    await expect(root.locator('[data-admin-plugin]')).toHaveCount(installed.length)
    const tmdb = root.locator(`[data-admin-plugin="${TMDB}"]`)
    await expect(tmdb).toContainText('Built in')
    await tmdb.locator('[data-admin-row-more]').click()
    const uninstall = page.locator('[data-admin-row-menu-item="uninstall"]')
    await expect(uninstall).toHaveAttribute('aria-disabled', 'true')
    await expect(uninstall).toContainText('built in')
    await page.keyboard.press('Escape')
  })

  test('the catalogue: install from the official repository and from a third-party one (a tick first); nothing is installed', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
    const sent = await fakeInstalls(page, adminApi)
    await app.goto('/admin/plugins/catalog')
    const root = app.pageRoot
    const card = root.locator('[data-admin-package]').filter({ has: page.locator('[data-admin-plugin-install]') }).first()
    await expect(card).toBeVisible()
    await card.locator('[data-admin-plugin-install]').click()
    await page.locator('[data-admin-plugin-install-go]').click()
    await expect(page.locator('[data-admin-plugin-installed]')).toBeVisible({ timeout: 15_000 })
    expect(sent[0]).toContain('repo.jellyfin.org')
    await page.locator('[data-admin-plugin-installed]').getByRole('button', { name: 'Later' }).click()

    // third party: Install anyway waits for the tick
    await root.getByRole('textbox', { name: /Search/ }).fill('Invented')
    await root.locator(`[data-admin-package="${FAKE}"] [data-admin-plugin-install]`).click()
    const go = page.locator('[data-admin-plugin-install-go]')
    await expect(page.getByRole('dialog')).toContainText('not checked by the Jellyfin team')
    // the dialog names the build Jellyfin will take, and the one it passes over
    await expect(page.getByRole('dialog')).toContainText('for Jellyfin 10.9 and newer')
    await expect(page.locator('[data-admin-plugin-passed-over]')).toContainText('lists the build for Jellyfin 10.9 first')
    await expect(go).toHaveAttribute('aria-disabled', 'true')
    await page.locator('[data-admin-check="trust"]').check()
    await go.click()
    await expect.poll(() => sent.length).toBe(2)
    expect(sent[1]).toContain('plugins.invented.example')
  })

  test('a plugin page: the sealed settings frame loads, raw settings are valid JSON, versions and About', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
    // the admin test server (8098) has Playback Reporting; a server without it has no settings page to show
    const installed = await adminApi.request<{ Id: string; Status: string }[]>('GET', '/Plugins')
    test.skip(!installed.some((p) => p.Id.replace(/-/g, '') === PLAYBACK_REPORTING && p.Status === 'Active'), 'Playback Reporting is not installed on this test server')
    await app.goto(`/admin/plugins/${PLAYBACK_REPORTING}`)
    const root = app.pageRoot
    // the "sealed frame" line went in the text pass (0cc7e25); the panel says who saves instead
    await expect(root.locator('[data-admin-panel="plugin-settings"]')).toContainText('Saved by the plugin')
    await expect(page.locator(`[data-admin-plugin-frame="${PLAYBACK_REPORTING}"]`)).toBeVisible({ timeout: 15_000 })
    await root.locator('[data-admin-raw-toggle]').click()
    await expect(root.locator('[data-admin-raw-settings]')).toContainText('Valid JSON')
    await expect(root.locator('[data-admin-panel="about"]')).toContainText('Version')
    await expect(root.locator('[data-admin-version]').first()).toBeVisible()
  })

  test('reinstall the same version number: one row per number; remove and restart, then the install dialog once the server is back (all answered in the browser)', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
    const realPlugins = await adminApi.request<object[]>('GET', '/Plugins')
    const realPackages = await adminApi.request<object[]>('GET', '/Packages')
    const { abi, short } = await serverAbi(adminApi)
    // the 10.11 build is installed and Jellyfin does not run it; the build for this server shares its number (listed first)
    let phase: 'installed' | 'deleted' | 'gone' | 'restart' = 'installed'
    const sent: string[] = []
    await page.route(/\/Packages(\?|$)/, async (route) => {
      const sections = {
        name: 'Invented Sections',
        guid: FAKE_SECTIONS,
        owner: 'community',
        category: 'General',
        description: 'An invented plugin for the test.',
        versions: [
          { version: '3.0.4.0', targetAbi: abi, ...INVENTED_REPO, sourceUrl: 'https://plugins.invented.example/s-new.zip' },
          { version: '3.0.4.0', targetAbi: '10.9.0.0', ...INVENTED_REPO, sourceUrl: 'https://plugins.invented.example/s-old.zip' },
          { version: '3.0.3.0', targetAbi: abi, ...INVENTED_REPO, sourceUrl: 'https://plugins.invented.example/s-prev.zip' },
        ],
      }
      await route.fulfill({ json: [...realPackages, sections] })
    })
    await page.route(/\/Plugins(\?|$)/, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback()
      const status = { installed: 'NotSupported', deleted: 'Deleted', gone: null, restart: 'Restart' }[phase]
      const mine = status ? [{ Id: FAKE_SECTIONS, Name: 'Invented Sections', Version: '3.0.4.0', Status: status, CanUninstall: true, HasImage: false }] : []
      await route.fulfill({ json: [...realPlugins, ...mine] })
    })
    await page.route(new RegExp(`/Plugins/${FAKE_SECTIONS}/`), async (route) => {
      if (route.request().method() !== 'DELETE') return route.fallback()
      sent.push(`DELETE ${new URL(route.request().url()).pathname}`)
      phase = 'deleted'
      await route.fulfill({ status: 204, body: '' })
    })
    await page.route(/\/System\/Restart$/, async (route) => {
      sent.push('POST /System/Restart')
      await route.fulfill({ status: 204, body: '' })
    })
    await page.route(/\/Packages\/Installed\//, async (route) => {
      const u = new URL(route.request().url())
      sent.push(`INSTALL ${u.searchParams.get('version')} ${u.searchParams.get('repositoryUrl')}`)
      phase = 'restart'
      await route.fulfill({ status: 204, body: '' })
    })

    // the plugin's page: one row per version number (the build Jellyfin installs), Reinstall on the installed one
    await app.goto(`/admin/plugins/${FAKE_SECTIONS}`)
    const root = app.pageRoot
    await expect(root.locator('[data-admin-version]')).toHaveCount(2)
    await expect(root.locator('[data-admin-version="3.0.4.0"]')).toContainText(`${short} or newer`)
    await expect(root.locator('[data-admin-version-reinstall="3.0.4.0"]')).toBeVisible()
    // not working on this server, no newer version: the settings panel offers the reinstall, not an install over itself
    await expect(root.locator('[data-admin-panel="plugin-settings"]')).toContainText('Reinstalling 3.0.4.0 gets its build for this server')
    await expect(root.locator('[data-admin-action="reinstall-plugin"]')).toBeVisible()

    // the installed list offers it too, beside the "not working" state
    await app.goto('/admin/plugins')
    const reinstall = root.locator(`[data-admin-plugin-reinstall="${FAKE_SECTIONS}"]`)
    await expect(reinstall).toHaveText('Reinstall 3.0.4.0')
    await reinstall.click()
    const ask = page.locator('[data-admin-plugin-reinstall-ask]')
    await expect(ask).toContainText('Jellyfin cannot install a version over itself')
    await expect(ask).toContainText(`for Jellyfin ${short}`)
    await ask.getByRole('button', { name: 'Cancel' }).click()
    expect(sent).toEqual([])
    await reinstall.click()
    await ask.getByRole('button', { name: 'Remove and restart' }).click()
    await expect.poll(() => sent).toEqual([`DELETE /Plugins/${FAKE_SECTIONS}/3.0.4.0`, 'POST /System/Restart'])
    const waiting = page.locator('[data-admin-plugin-reinstalling]')
    await expect(waiting).toContainText('the server is restarting')
    // still listed (as Deleted) until the server is back: no install yet
    await page.waitForTimeout(3500)
    await expect(page.locator('[data-web-dialog="admin-plugin-install"]')).toHaveCount(0)

    // the server is back without it: the install dialog asks, with its third-party tick
    phase = 'gone'
    await serverBack(page)
    const install = page.locator('[data-web-dialog="admin-plugin-install"]')
    await expect(install).toBeVisible({ timeout: 10_000 })
    await expect(install).toContainText('Invented Sections 3.0.4.0')
    await expect(install).toContainText(`for Jellyfin ${short} and newer`)
    await page.locator('[data-admin-check="trust"]').check()
    await page.locator('[data-admin-plugin-install-go]').click()
    await expect(page.locator('[data-admin-plugin-installed]')).toBeVisible({ timeout: 15_000 })
    expect(sent[2]).toBe(`INSTALL 3.0.4.0 ${INVENTED_REPO.repositoryUrl}`)
    await page.locator('[data-admin-plugin-installed]').getByRole('button', { name: 'Later' }).click()
    expect(sent).toHaveLength(3)
  })

  test('repositories: a switch waits for the Save bar (discarded); a wrong address is refused in the dialog', { tag: [TAG.admin] }, async ({ app, page }) => {
    const sent: string[] = []
    await page.route(/\/Repositories$/, async (route) => (route.request().method() === 'POST' ? (sent.push('POST'), route.fulfill({ status: 204, body: '' })) : route.fallback()))
    await app.goto('/admin/plugins/repositories')
    const root = app.pageRoot
    const row = root.locator('[data-admin-repo]').first()
    await expect(row).toContainText('Official')
    await row.getByRole('switch').click()
    await expect(root.locator('[data-admin-save-bar]')).toBeVisible()
    await root.locator('[data-admin-discard]').click()
    await expect(root.locator('[data-admin-save-bar]')).toHaveCount(0)
    await root.locator('[data-admin-action="add-repository"]').click()
    const dialog = page.locator('[data-admin-add-repo]')
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Invented')
    await dialog.getByRole('textbox', { name: 'Address of its manifest' }).fill('not an address')
    await expect(dialog).toContainText('https://')
    await expect(dialog.locator('[data-admin-add-repo-go]')).toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Escape')
    expect(sent).toEqual([])
  })
})
