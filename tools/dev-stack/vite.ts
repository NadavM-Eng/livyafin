// Dev-only Vite middleware: `npm run dev` serves our real /wh-api routes (sign-up, the list of accounts left without a password, Request content) on the throwaway test Jellyfin and an in-process Seerr stand-in, and a browser that opted in (the wh-dev-stack cookie) gets a /config.json that switches them on; POST /__dev/stack sets their state for e2e and the Help pictures.
//   GET  /__dev/stack          opts this browser in and opens the app; ?off=1 opts it out (the app's own API calls send no
//                              cookies, so only /config.json looks at it: without it the app never calls /wh-api).
//                              Opt in only while signed in to a throwaway server: our routes ask the throwaway who the
//                              page's token belongs to, so a real server's token would go there (refused, but sent). The
//                              opt-in is refused unless the dev app's Jellyfin (VITE_DEV_JELLYFIN_URL) is a throwaway one.
//   POST /__dev/stack {op, …}  reset · add · approve · connection · person · noPassword (JSON, this origin)
// Only in `vite serve` (configureServer; nothing for builds or `vite preview`), and only for this machine (403 for anyone
// else). It reaches nothing but a throwaway Jellyfin (loopback, ports 8097-8099) and the stand-in: no Seerr address is ever
// contacted, whatever .env.local says. Its data (a few KB of JSON) lives under the dev server's own Vite cache
// (git-ignored) and goes when the dev server closes; one stopped by force leaves it until its next stack starts.
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'
import { getRequestListener } from '@hono/node-server'
import { Hono, type Context } from 'hono'
import { loadEnv, type Plugin, type ViteDevServer } from 'vite'
import { createAdminCheck } from '../../server/adminCheck.ts'
import { loadConfig, type ServerConfig } from '../../server/config.ts'
import { openJsonStore } from '../../server/dataStore.ts'
import { createNoPasswordList, NO_PASSWORD_ADMIN_MOUNT, NO_PASSWORD_MOUNT, reviveNoPassword } from '../../server/noPasswordList.ts'
import { createUserCheck } from '../../server/qcPopup/userCheck.ts'
import { sameOriginJson } from '../../server/sameOriginJson.ts'
import { SEERR_ACCESS_ADMIN_MOUNT } from '../../server/seerrAccess/accessAdminRoutes.ts'
import { SEERR_ACCESS_MOUNT } from '../../server/seerrAccess/accessViewerRoutes.ts'
import { createKeyStore } from '../../server/seerrAccess/keyStore.ts'
import { createSeerrStandIn } from '../../server/seerrAccess/seerrStandIn.ts'
import { createSeerrServerMode } from '../../server/seerrAccess/serverMode.ts'
import { SEERR_VIEWER_MOUNT } from '../../server/seerrAccess/viewerRoutes.ts'
import { PERM } from '../../server/seerrAccess/viewerRules.ts'
import { SIGNUP_MOUNT } from '../../server/signup/routes.ts'
import type { NoPasswordMark } from '../../src/api/seerrAccess/types.ts'
import type { SignupRow } from '../../src/api/signup/types.ts'
import { isThrowaway, send } from '../vite-dev-session.ts'
import { createSignupStack } from './signup.ts'

const COOKIE = 'wh-dev-stack'
// https: the server's own configuration refuses a plain-http Seerr outside the home network (the stand-in answers in-process)
const SEERR = 'https://seerr-standin.invalid'
/** The stand-in's key (made up): e2e types it into Server › Request service. */
const KEY = 'good-key-12345678'
const ID = /^[0-9a-f]{32}$/

type Server = 'test' | 'test-admin'
type Stack = Awaited<ReturnType<typeof createStack>>

/** The throwaway Jellyfin `/__dev/session?server=` signs in to, or null when that is not a throwaway one. */
function throwawayUrl(env: Record<string, string>, server: Server): string | null {
  const url = (server === 'test-admin' ? env.TESTSRV_ADMIN_INSTANCE_URL || 'http://localhost:8098' : env.TESTSRV_URL)?.trim().replace(/\/+$/, '')
  return url && isThrowaway(url) ? url : null
}

/**
 * The server's own configuration for these routes, read as production reads its environment (server/config.ts). DIST_DIR
 * points at a folder that does not exist: nothing is served from it, and no dist/config.json is read.
 */
function stackConfig(dataDir: string, jellyfinUrl: string, publicUrl: string, secret: Buffer, envKey: string | null): ServerConfig {
  return loadConfig({
    DIST_DIR: join(dataDir, 'no-dist'),
    DATA_DIR: dataDir,
    TRUST_PROXY: 'false',
    JELLYFIN_INTERNAL_URL: jellyfinUrl,
    SIGNUP_ENABLED: 'true',
    SIGNUP_SECRET: secret.toString('base64url'),
    SIGNUP_PUBLIC_URL: publicUrl,
    SEERR_SERVER_MODE: 'true',
    SEERR_URL: SEERR,
    SEERR_API_KEY: envKey ?? undefined,
  })
}

/** `home`: the folder stacks keep their data in. `ownerId`: the Jellyfin administrator who is Seerr's owner (user 1), as in a real setup; made up when not given. */
async function createStack(home: string, jellyfinUrl: string, publicUrl: string, ownerId?: string) {
  mkdirSync(home, { recursive: true })
  const dataDir = mkdtempSync(join(home, 'stack-'))
  const secret = randomBytes(32)
  const checks = { checkUser: createUserCheck({ jellyfinUrl }), checkAdmin: createAdminCheck({ jellyfinUrl }) }
  // Seerr's owner (user 1, the key's own user) is all the stand-in knows at first
  const owner = ownerId && ID.test(ownerId) ? ownerId : 'f'.repeat(32)
  const standIn = createSeerrStandIn({ apiKey: KEY, users: [{ id: 1, jellyfinUserId: owner, displayName: 'Owner', email: 'owner@example.test', permissions: PERM.ADMIN }] })
  const jellyfinOrigin = new URL(jellyfinUrl).origin
  let seerrDown = false
  let envKey: string | null = null

  /** The only way out for Request content: the throwaway Jellyfin, or the stand-in in this process. */
  const fetchImpl: typeof fetch = async (input, init) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    if (url.origin === jellyfinOrigin) return fetch(req)
    if (url.origin !== SEERR) throw new TypeError(`dev stack: nothing leaves for ${url.origin}`)
    if (seerrDown) throw new TypeError('fetch failed')
    if (req.method === 'POST' && url.pathname === '/api/v1/user/import-from-jellyfin') {
      // Seerr imports from its own Jellyfin: here the same throwaway server, which knows every id it was asked for
      const ids = ((await req.clone().json()) as { jellyfinUserIds?: unknown }).jellyfinUserIds
      for (const id of Array.isArray(ids) ? ids : []) {
        if (typeof id === 'string' && !standIn.state.jellyfinUsers.some((u) => u.Id === id)) standIn.state.jellyfinUsers.push({ Id: id, Name: id })
      }
    }
    try {
      return await standIn.app.fetch(req)
    } finally {
      // the stand-in logs every call for tests; a dev server would keep them all
      standIn.state.calls.length = 0
    }
  }

  let mode: NonNullable<ReturnType<typeof createSeerrServerMode>> | undefined
  let app = new Hono()
  const { trustProxy, signup: signupCfg } = stackConfig(dataDir, jellyfinUrl, publicUrl, secret, null)
  const signup = createSignupStack({ cfg: { trustProxy, signup: signupCfg! }, dataDir, checkAdmin: checks.checkAdmin, afterDone: (tick, auth) => mode!.afterSignupDone(tick, auth) })

  /** Request content and the no-password list read again from their files (caches and streams start over), all routes mounted. */
  function rebuild() {
    mode?.closeStreams()
    const cfg = stackConfig(dataDir, jellyfinUrl, publicUrl, secret, envKey)
    const list = createNoPasswordList({ dataDir, cfg: { trustProxy: cfg.trustProxy }, ...checks })
    const m = createSeerrServerMode(cfg, { noPassword: (id) => list.has(id), checks, fetchImpl })!
    mode = m
    // in server/app.ts's order: a folder inside another's first
    app = new Hono()
    app.route(SIGNUP_MOUNT, signup.routes())
    app.route(NO_PASSWORD_ADMIN_MOUNT, list.admin)
    app.route(NO_PASSWORD_MOUNT, list.viewer)
    app.route(SEERR_ACCESS_ADMIN_MOUNT, m.admin)
    app.route(SEERR_ACCESS_MOUNT, m.access)
    app.route(SEERR_VIEWER_MOUNT, m.viewer)
    app.all('/wh-api/*', (c) => c.json({ code: 'not_found', message: 'No such route' }, 404))
  }

  /** Seerr answering or not; its key set in the panel ('admin') or in the server's configuration ('env'). */
  async function connection(state: 'ok' | 'unreachable', source: 'env' | 'admin' = 'admin') {
    const keys = createKeyStore({ envKey: null, secret, dataDir })
    if (source === 'admin') await keys.save(KEY, 'dev-stack')
    else if (keys.source() === 'admin') await keys.remove()
    envKey = source === 'env' ? KEY : null
    seerrDown = state === 'unreachable'
    rebuild()
  }

  /** What Seerr has for a Jellyfin person: no account, one without request permission, one that may request, or an administrator. */
  function person(jellyfinUserId: string, seerr: 'none' | 'no_permission' | 'can_request' | 'admin', autoApprove: 'none' | 'movies' | 'all' = 'none') {
    const users = standIn.state.users
    const i = users.findIndex((u) => u.jellyfinUserId === jellyfinUserId)
    if (seerr === 'none') {
      if (i >= 0) users.splice(i, 1)
    } else {
      const auto = autoApprove === 'all' ? PERM.AUTO_APPROVE : autoApprove === 'movies' ? PERM.AUTO_APPROVE_MOVIE : 0
      const permissions = seerr === 'admin' ? PERM.ADMIN : seerr === 'no_permission' ? 0 : PERM.REQUEST | auto
      if (i >= 0) users[i]!.permissions = permissions
      else users.push({ id: standIn.state.nextUserId++, jellyfinUserId, displayName: jellyfinUserId, email: `${jellyfinUserId}@example.test`, permissions })
    }
    rebuild()
  }

  /** Puts a person on the list of accounts left without a password, or takes them off. */
  async function markNoPassword(jellyfinUserId: string, on: boolean, name = '') {
    const store = openJsonStore({ dir: dataDir, name: 'no-password.json', init: () => ({ marks: [] as NoPasswordMark[] }), revive: reviveNoPassword })
    await store.mutate((d) => {
      d.marks = d.marks.filter((m) => m.jellyfinUserId !== jellyfinUserId)
      if (on) d.marks.push({ jellyfinUserId, name, at: new Date().toISOString() })
    })
    rebuild()
  }

  /** Approves `username`'s waiting request as an administrator would (the Help pictures; no Jellyfin account is made). */
  async function approve(username: string, kind?: string) {
    const auth = signup.adminAuthorization('dev-stack-help')
    const call = async (path: string, body?: unknown) => {
      const res = await signup.routes().request(path, { method: body ? 'POST' : 'GET', headers: { authorization: auth, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      if (!res.ok) throw new Error(`dev stack: ${path} answered ${res.status}`)
      return res.json() as Promise<unknown>
    }
    const rows = (await call('/admin/requests?state=pending')) as SignupRow[]
    const row = rows.find((r) => r.username === username && (!kind || r.kind === kind))
    if (!row) throw new Error(`dev stack: no waiting request of ${username}`)
    const jellyfinUserId = 'd'.repeat(32)
    await call(`/admin/requests/${row.id}/begin`, { username })
    await call(`/admin/requests/${row.id}/progress`, { jellyfinUserId })
    await call(`/admin/requests/${row.id}/approve`, { jellyfinUserId, oneTimePassword: randomBytes(18).toString('base64url'), presets: [], deliver: 'device' })
    return { id: row.id }
  }

  await signup.reset({ fixtures: true })
  await connection('ok')
  return {
    jellyfinUrl,
    signup,
    connection,
    person,
    markNoPassword,
    approve,
    app: () => app,
    rebuild,
    close() {
      mode?.closeStreams()
      rmSync(dataDir, { recursive: true, force: true })
    },
  }
}

/**
 * This machine only (127.0.0.0/8, ::1): the stack acts as an administrator on the throwaway server, so nothing on the
 * network may reach it, whatever host the dev server listens on (`--host` for phone tests). Phones reach it through
 * `adb reverse`, which arrives from loopback.
 */
export const fromThisMachine = (req: IncomingMessage): boolean => /^(127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '') || req.socket.remoteAddress === '::1'

const hasCookie = (req: IncomingMessage) => (req.headers.cookie ?? '').split(';').some((c) => c.trim() === `${COOKIE}=1`)

export function devStack(): Plugin {
  return {
    name: 'wholphin-dev-stack',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      let stack: Stack | null = null
      let starting: Promise<Stack | null> | null = null
      const env = () => loadEnv(server.config.mode, server.config.envDir || server.config.root, '')
      const publicUrl = () => (server.resolvedUrls?.local[0] ?? `http://localhost:${server.config.server.port}/`).replace(/\/+$/, '')
      // one folder per dev server (each has its own Vite cache), emptied of what a dev server stopped by force left
      // before this one's first stack (not at start: Vitest loads this config too, and never asks for a stack)
      const home = join(server.config.cacheDir, 'dev-stack')
      let emptied = false

      /** The stack on the throwaway server `which` (by default the one TESTSRV_INSTANCE names); `fresh` starts it over. */
      async function start(which: Server | undefined, fresh: boolean, ownerId?: string): Promise<Stack | null> {
        const url = throwawayUrl(env(), which ?? (process.env.TESTSRV_INSTANCE === 'admin' ? 'test-admin' : 'test'))
        if (!url) return null
        if (stack && stack.jellyfinUrl === url && !fresh) return stack
        stack?.close()
        stack = null
        if (!emptied) rmSync(home, { recursive: true, force: true })
        emptied = true
        stack = await createStack(home, url, publicUrl(), ownerId)
        return stack
      }
      const current = () => (starting ??= start(undefined, false).finally(() => (starting = null)))
      /** A new stack (empty data folder, stand-in as at first, fresh limits), after any start still running. */
      const restart = async (which: Server | undefined, ownerId: string | undefined) => {
        await starting
        return (starting = start(which, true, ownerId).finally(() => (starting = null)))
      }
      // the data goes with the dev server (a few kilobytes of JSON while it runs)
      server.httpServer?.once('close', () => {
        stack?.close()
        rmSync(home, { recursive: true, force: true })
      })

      const control = new Hono()
      control.use(sameOriginJson({ trustProxy: false }))
      control.onError((err, c) => c.json({ error: err instanceof Error ? err.message : 'failed' }, 500))
      control.post('/__dev/stack', async (c) => {
        const b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
        const op = b?.op
        if (op === 'reset') {
          // `adminId`: the administrator the page is signed in as, named by the made-up requests and Seerr's owner
          const adminId = typeof b?.adminId === 'string' ? b.adminId : undefined
          const s = await restart(b?.server === 'test' || b?.server === 'test-admin' ? b.server : undefined, adminId)
          if (!s) return c.json({ error: 'no throwaway Jellyfin in .env.local (TESTSRV_URL, or TESTSRV_ADMIN_INSTANCE_URL)' }, 409)
          await s.signup.reset({ fixtures: b?.fixtures === true, adminId, settings: (b?.settings ?? {}) as object })
          s.rebuild()
          return c.json({ ok: true })
        }
        const s = await current()
        if (!s) return c.json({ error: 'no throwaway Jellyfin in .env.local' }, 409)
        return run(c, s, op, b ?? {})
      })

      async function run(c: Context, s: Stack, op: unknown, b: Record<string, unknown>) {
        const str = (k: string) => (typeof b[k] === 'string' ? (b[k] as string) : undefined)
        const id = str('jellyfinUserId')
        switch (op) {
          case 'add':
            if (!str('username')) return c.json({ error: 'username' }, 400)
            return c.json(await s.signup.add({ kind: b.kind === 'reset' ? 'reset' : 'signup', username: str('username')!, note: str('note'), language: str('language'), deviceId: str('deviceId'), deviceName: str('deviceName') }))
          case 'approve':
            return c.json(await s.approve(str('username') ?? '', str('kind')))
          case 'connection': {
            const state = b.state === 'ok' || b.state === 'unreachable' ? b.state : null
            if (!state) return c.json({ error: 'state' }, 400)
            await s.connection(state, b.source === 'env' ? 'env' : 'admin')
            return c.json({ ok: true })
          }
          case 'person': {
            const seerr = (['none', 'no_permission', 'can_request', 'admin'] as const).find((x) => x === b.seerr)
            if (!id || !ID.test(id) || !seerr) return c.json({ error: 'jellyfinUserId, seerr' }, 400)
            s.person(id, seerr, b.autoApprove === 'all' || b.autoApprove === 'movies' ? b.autoApprove : 'none')
            return c.json({ ok: true })
          }
          case 'noPassword':
            if (!id || !ID.test(id)) return c.json({ error: 'jellyfinUserId' }, 400)
            await s.markNoPassword(id, b.on !== false, str('name'))
            return c.json({ ok: true })
          default:
            return c.json({ error: 'unknown op' }, 400)
        }
      }

      const listener = getRequestListener(
        (incoming, env) => {
          // the platform's own Request: Hono's middlewares copy it with `new Request()` (bodyLimit), which refuses the
          // adapter's lightweight one unless the adapter replaces the global classes, which it must not do inside Vite
          const init: RequestInit & { duplex: 'half' } = { method: incoming.method, headers: incoming.headers, body: incoming.body, signal: incoming.signal, duplex: 'half' }
          const req = new Request(incoming.url, init)
          if (new URL(req.url).pathname === '/__dev/stack') return control.fetch(req, env)
          // a reset may have closed the stack since this request was let in
          return stack ? stack.app().fetch(req, env) : Response.json({ code: 'unknown', message: 'The dev stack is starting over' }, { status: 503 })
        },
        { overrideGlobalObjects: false },
      )

      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0]
        const ours = path === '/__dev/stack' || path.startsWith('/wh-api/')
        if (!fromThisMachine(req)) return ours ? send(res, 403, { code: 'forbidden', message: 'The dev stack answers this machine only' }) : next()
        if (path === '/__dev/stack' && req.method === 'GET') {
          const off = new URL(req.url ?? '/', 'http://dev.local').searchParams.get('off') === '1'
          if (!off && !isThrowaway(env().VITE_DEV_JELLYFIN_URL ?? '')) {
            return send(res, 409, { code: 'not_throwaway', message: 'Opt in while the dev app uses a throwaway Jellyfin: set VITE_DEV_JELLYFIN_URL to one in .env.local' })
          }
          res.statusCode = 302
          res.setHeader('Set-Cookie', `${COOKIE}=${off ? '' : '1'}; Path=/; SameSite=Strict${off ? '; Max-Age=0' : ''}`)
          res.setHeader('Location', '/')
          return res.end()
        }
        if (path === '/__dev/stack') return void listener(req, res)
        if (!ours && !(path === '/config.json' && hasCookie(req))) return next()
        void current().then((s) => {
          if (!s) return send(res, 503, { code: 'unknown', message: 'The dev stack needs a throwaway Jellyfin in .env.local' })
          if (path !== '/config.json') return void listener(req, res)
          // public/config.json, and the switches production's server adds when these routes exist (server/app.ts buildClientConfig)
          let base: Record<string, unknown> = {}
          try {
            base = JSON.parse(readFileSync(join(server.config.publicDir, 'config.json'), 'utf8')) as Record<string, unknown>
          } catch {
            // none: the switches only
          }
          send(res, 200, { ...base, signup: true, publicUrl: publicUrl(), seerrServer: true, noPasswordList: true })
        }, next)
      })
    },
  }
}
