// Guards that the development stack stays out of production and off the network: its Vite plugin mounts only in `vite serve`, answers this machine only, and neither the production server nor the app's own code can reach it.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Connect, ViteDevServer } from 'vite'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { devStack } from './vite.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const IMPORT = /\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm

/** Every file of this repository `entry` reaches through relative imports (written-out paths only), from the root. */
function reached(entry: string): string[] {
  const seen = new Set<string>()
  const todo = [resolve(ROOT, entry)]
  while (todo.length) {
    const file = todo.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    for (const m of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3]
      if (!spec?.startsWith('.')) continue
      const base = resolve(dirname(file), spec)
      const hit = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find((f) => /\.(tsx?|m?js)$/.test(f) && existsSync(f))
      if (hit) todo.push(hit)
    }
  }
  return [...seen].map((f) => relative(ROOT, f).replaceAll('\\', '/'))
}

// an empty env folder: the tests set what they need, and never read this machine's .env.local
const ENV_DIR = mkdtempSync(join(tmpdir(), 'ww-dev-stack-env-'))
afterAll(() => rmSync(ENV_DIR, { recursive: true, force: true }))
afterEach(() => vi.unstubAllEnvs())

/** The plugin's middleware as a dev server mounts it (nothing listens, no stack starts). */
function middleware(): Connect.NextHandleFunction {
  const mounted: Connect.NextHandleFunction[] = []
  const server = { config: { mode: 'test', root: ROOT, envDir: ENV_DIR, cacheDir: join(ROOT, 'node_modules', '.vite'), publicDir: join(ROOT, 'public'), server: { port: 0 } }, middlewares: { use: (fn: Connect.NextHandleFunction) => mounted.push(fn) } }
  ;(devStack().configureServer as (s: ViteDevServer) => void)(server as unknown as ViteDevServer)
  return mounted[0]!
}

/** One request from `remoteAddress`: the status it got, and whether it was passed on to the rest of the dev server. */
function ask(mw: Connect.NextHandleFunction, method: string, url: string, remoteAddress: string) {
  const res = { statusCode: 200, setHeader: () => undefined, end: () => undefined }
  let passedOn = false
  void mw({ method, url, headers: {}, socket: { remoteAddress } } as unknown as IncomingMessage, res as unknown as ServerResponse, () => (passedOn = true))
  return { status: res.statusCode, passedOn }
}

describe('the dev stack stays out of production', () => {
  it('mounts only in `vite serve`: no build, and nothing for `vite preview`', () => {
    expect(devStack().apply).toBe('serve')
    expect(devStack().configurePreviewServer).toBeUndefined()
  })

  it('answers this machine only: the controls and our routes refuse anyone else with 403', () => {
    const mw = middleware()
    for (const [method, url] of [['GET', '/__dev/stack'], ['POST', '/__dev/stack'], ['GET', '/wh-api/signup/admin/requests'], ['POST', '/wh-api/seerr-access/ask']]) {
      for (const from of ['192.168.7.20', '::ffff:192.168.7.20', '10.0.0.2', 'fe80::1']) expect(ask(mw, method!, url!, from), `${method} ${url} from ${from}`).toEqual({ status: 403, passedOn: false })
    }
    // anything else is the dev server's own business; another machine gets the plain /config.json
    expect(ask(mw, 'GET', '/config.json', '192.168.7.20').passedOn).toBe(true)
    // this machine is let in: opting in answers with the cookie and a redirect
    vi.stubEnv('VITE_DEV_JELLYFIN_URL', 'http://localhost:8097')
    for (const from of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) expect(ask(mw, 'GET', '/__dev/stack', from).status).toBe(302)
  })

  it('lets a browser opt in only while the dev app uses a throwaway Jellyfin (a real token must not go to it)', () => {
    const mw = middleware()
    for (const url of ['', 'http://192.168.7.5:8096', 'https://jellyfin.example', 'http://localhost:8096']) {
      vi.stubEnv('VITE_DEV_JELLYFIN_URL', url)
      expect(ask(mw, 'GET', '/__dev/stack', '127.0.0.1').status, url || 'unset').toBe(409)
      // opting out always works
      expect(ask(mw, 'GET', '/__dev/stack?off=1', '127.0.0.1').status).toBe(302)
    }
    for (const url of ['http://localhost:8097', 'http://127.0.0.1:8098/']) {
      vi.stubEnv('VITE_DEV_JELLYFIN_URL', url)
      expect(ask(mw, 'GET', '/__dev/stack', '127.0.0.1').status, url).toBe(302)
    }
  })

  it('is never reached from the production server (server/index.ts, bundled into the image)', () => {
    const files = reached('server/index.ts')
    expect(files).toContain('server/signup/routes.ts')
    expect(files.filter((f) => f.startsWith('tools/') || f.endsWith('seerrStandIn.ts'))).toEqual([])
  })

  it("is never reached from the app's own code (src/main.tsx), nor are the made-up requests or the test helper", () => {
    const files = reached('src/main.tsx')
    expect(files.length).toBeGreaterThan(300)
    expect(files.filter((f) => !f.startsWith('src/') || /src\/api\/signup\/(fixtures|plainApi)\.ts$/.test(f))).toEqual([])
  })
})
