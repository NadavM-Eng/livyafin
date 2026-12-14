// Screenshot scenes of the plugin reinstall (Jellyfin 12 upgrade night): an invented plugin installed as its 10.11 build and not running, whose build for this server shares its version number; the installed list, its page and the reinstall dialogs. Every plugin read and every change is answered in the browser.
import type { Page } from '@playwright/test'
import type { Scene } from '../types.ts'
import { adminScene } from './adminScene.ts'

// TESTSRV_INSTANCE=admin npx tsx tools/shots/cli.ts --as admin --scene 'admin-plugin*' --theme PURPLE --viewport wide,narrow --channel msedge --workers 1
// One worker: two catalogue reads at one moment can make Jellyfin answer 500.

const ID = 'ffffffffffffffffffffffffffffff02'
const REPO = { repositoryName: 'Invented plugins', repositoryUrl: 'https://plugins.invented.example/manifest.json' }

/** The invented plugin beside the server's own lists; any change the page sends to the server (remove, restart, install) gets a 204 here. */
async function invented(page: Page) {
  const app = new URL(page.url()).origin
  await page.route(
    (url) => url.origin !== app,
    (route) => (route.request().method() === 'GET' ? route.fallback() : route.fulfill({ status: 204, body: '' })),
  )
  await page.route(/\/Packages(\?|$)/, async (route) => {
    // two catalogue reads at one moment make Jellyfin answer 500 (it rewrites an installed plugin's image file on each read):
    // take one more try, then the server's own answer
    let res = await route.fetch()
    if (!res.ok()) res = await route.fetch()
    if (!res.ok()) return route.fulfill({ response: res })
    const real = (await res.json()) as object[]
    // the build "for this server": the server's own major.minor
    const info = (await (await page.request.get(new URL('/System/Info/Public', route.request().url()).href)).json()) as { Version: string }
    const abi = `${info.Version.split('.').slice(0, 2).join('.')}.0.0`
    const sections = {
      name: 'Invented Sections',
      guid: ID,
      owner: 'community',
      category: 'General',
      description: 'Adds invented rows to the home screen.',
      overview: 'Adds invented rows to the home screen.',
      versions: [
        { version: '3.0.4.0', targetAbi: abi, ...REPO, timestamp: '2026-10-05T21:33:44Z', changelog: '- Built for this Jellyfin\n- Faster start' },
        { version: '3.0.4.0', targetAbi: '10.9.0.0', ...REPO, timestamp: '2026-10-05T21:33:44Z', changelog: '- Built for older servers' },
        { version: '3.0.3.0', targetAbi: abi, ...REPO, timestamp: '2026-09-18T10:02:11Z', changelog: '- Fixes' },
      ],
    }
    await route.fulfill({ json: [...real, sections] })
  })
  await page.route(/\/Plugins(\?|$)/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const real = (await (await route.fetch()).json()) as object[]
    await route.fulfill({ json: [...real, { Id: ID, Name: 'Invented Sections', Version: '3.0.4.0', Status: 'NotSupported', CanUninstall: true, HasImage: false, Description: 'Adds invented rows to the home screen.' }] })
  })
}

async function list(page: Page) {
  await invented(page)
  await page.reload()
  await page.locator(`[data-admin-plugin-reinstall="${ID}"]`).waitFor()
}

async function pluginPage(page: Page) {
  await invented(page)
  await page.goto(new URL(`/admin/plugins/${ID}`, page.url()).href)
  await page.locator('[data-admin-version-reinstall]').waitFor()
}

async function ask(page: Page) {
  await list(page)
  await page.locator(`[data-admin-plugin-reinstall="${ID}"]`).click()
  await page.locator('[data-admin-plugin-reinstall-ask]').waitFor()
}

async function waiting(page: Page) {
  await ask(page)
  // answered in the browser (see `invented`): nothing is removed and the server does not restart
  await page.locator('[data-admin-plugin-reinstall-ask] [data-web-dialog-buttons] button').last().click()
  await page.locator('[data-admin-plugin-reinstalling]').waitFor()
}

const scene = (name: string, prepare: (page: Page) => Promise<void>, fullPage = false) => adminScene(name, '/admin/plugins', prepare, fullPage)

export const adminPluginsScenes: Scene[] = [
  scene('admin-plugins-reinstall', list),
  scene('admin-plugin-reinstall-page', pluginPage, true),
  scene('admin-plugin-reinstall-ask', ask),
  scene('admin-plugin-reinstall-wait', waiting),
]
