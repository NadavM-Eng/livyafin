// Keeps automated browser tests out of the way on a machine someone is using:
//   1. every Chromium/Edge/Chrome that Playwright launches gets --mute-audio (Playwright only mutes
//      headless browsers by default, and playback tests run real media);
//   2. every Playwright launch (Chromium, Firefox, WebKit) is forced headless, so no window opens or
//      steals focus, even if a script asks for `headless: false`. Set WW_ALLOW_HEADED=1 in the
//      environment to allow a visible window for a manual debugging session.
//   3. every browser context gets a page script that refuses non-GET requests to /Users and /Sessions (sign-in,
//      sign-out, capabilities and playback reports excepted), so no test or picture script can change an account or
//      another device's session by accident (a picture script once renamed the test user). A context that must write
//      sets `globalThis.__wwAccountWrites = true` in an init script before it opens a page (e2e: the accountWrites option).
// Decoding and Web Audio analysis still work when muted, so audio assertions are unaffected.
// Runs automatically after `npm install` (postinstall); safe to run repeatedly; no-op without Playwright.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const file = resolve(root, 'node_modules/playwright-core/lib/coreBundle.js')

/** Runs as an init script in every page: refuses account and session writes that fetch, XHR or a beacon would send. */
function pageWriteGuard() {
  const blocked = (method, url) =>
    !globalThis.__wwAccountWrites &&
    !/^(GET|HEAD|OPTIONS)$/i.test(method || 'GET') &&
    /\/(Users|Sessions)(\/|\?|$)/i.test(url) &&
    !/\/Users\/(AuthenticateByName|AuthenticateWithQuickConnect)\b|\/Sessions\/(Logout|Capabilities|Playing)\b/i.test(url)
  const refuse = (method, url) => console.error(`[write-guard] blocked ${method} ${url}: a page a test opens may not change accounts or sessions`)
  const fetch0 = globalThis.fetch
  globalThis.fetch = function (input, init) {
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
    const url = String(input instanceof Request ? input.url : input)
    if (!blocked(method, url)) return fetch0.apply(this, arguments)
    refuse(method, url)
    return Promise.reject(new TypeError('blocked by the write guard'))
  }
  const open = XMLHttpRequest.prototype.open
  const send = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.open = function (method, url) {
    this.wwRequest = [method, String(url)]
    return open.apply(this, arguments)
  }
  XMLHttpRequest.prototype.send = function () {
    const [method, url] = this.wwRequest ?? []
    if (!blocked(method, url)) return send.apply(this, arguments)
    refuse(method, url)
    throw new DOMException('blocked by the write guard', 'NetworkError')
  }
  const beacon = navigator.sendBeacon?.bind(navigator)
  if (beacon) navigator.sendBeacon = (url, data) => (blocked('POST', String(url)) ? (refuse('POST', String(url)), false) : beacon(url, data))
}

const PATCHES = [
  {
    name: 'mute audio',
    mark: 'wholphin-web: never play test audio',
    find: 'const chromeArguments = [...chromiumSwitches()];',
    replace: 'const chromeArguments = [...chromiumSwitches(), "--mute-audio" /* wholphin-web: never play test audio */];',
  },
  {
    name: 'force headless',
    mark: 'wholphin-web: no test windows',
    find: 'let { headless = true, downloadsPath, proxy } = options;',
    replace:
      'let { headless = true, downloadsPath, proxy } = options;\n        if (!process.env.WW_ALLOW_HEADED) headless = true; /* wholphin-web: no test windows */',
  },
  {
    // both places a context is made: Browser.newContext (newPage and the test runner too) and launchPersistentContext
    name: 'account write guard',
    mark: 'wholphin-web: no account writes',
    find: 'await context._initializeHarFromOptions(options.recordHar);\n        await this._instrumentation.runAfterCreateBrowserContext(context);',
    replace:
      'await context._initializeHarFromOptions(options.recordHar);\n        await context.addInitScript({ content: ' +
      JSON.stringify(`(${pageWriteGuard})()`) +
      ' }); /* wholphin-web: no account writes */\n        await this._instrumentation.runAfterCreateBrowserContext(context);',
  },
]

if (!existsSync(file)) {
  console.log('quiet-playwright: playwright-core not installed, nothing to do')
} else {
  let src = readFileSync(file, 'utf8')
  let changed = false
  for (const p of PATCHES) {
    if (src.includes(p.mark)) {
      console.log(`quiet-playwright: ${p.name}: already applied`)
    } else if (!src.includes(p.find)) {
      // Playwright changed its launch code. Fail loudly: a silent miss means sound or windows on someone's desktop.
      console.error(`quiet-playwright: ${p.name}: launch code not recognized; update tools/quiet-playwright.mjs`)
      process.exitCode = 1
    } else {
      src = src.split(p.find).join(p.replace)
      changed = true
      console.log(`quiet-playwright: ${p.name}: applied`)
    }
  }
  if (changed) writeFileSync(file, src)
}
