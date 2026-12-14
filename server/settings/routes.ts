// The /wh-api/settings routes: the defaults for any signed-in Jellyfin user, and the administrator's catalog of defaults and presets; same-origin JSON, size caps and limits, errors as { code, message }.
import { Hono, type Context } from 'hono'
import type { Catalog, DefaultsAnswer } from '../../src/api/settingsCatalog/types.ts'
import type { AdminCheck } from '../adminCheck.ts'
import { adminGate, jsonApi, refuseSignedIn } from '../apiKit.ts'
import type { ServerConfig } from '../config.ts'
import type { JsonStore } from '../dataStore.ts'
import type { createUserCheck } from '../qcPopup/userCheck.ts'
import { clientAddress } from '../requestInfo.ts'
import { readJsonObject } from '../jsonBody.ts'
import { signedIn } from '../signedIn.ts'
import { createRateLimiter, limitKey, type RateLimiter } from '../signup/rateLimit.ts'
import { CatalogError, putDefault, removeDefault } from './catalog.ts'

export { SETTINGS_MOUNT } from '../../src/api/settingsCatalog/types.ts'

const BODY_MAX = 16 * 1024
const MIN = 60_000

export interface SettingsRouteDeps {
  cfg: Pick<ServerConfig, 'trustProxy'>
  store: JsonStore<Catalog>
  checkAdmin: AdminCheck
  checkUser: ReturnType<typeof createUserCheck>
  now?: () => number
  log?: (line: string) => void
  limits?: Partial<Record<'read' | 'readAddress' | 'authFails' | 'admin', number>>
}

type Env = { Variables: { admin: string } }

const errorBody = (code: string, message: string) => ({ code, message })

export function createSettingsRoutes(deps: SettingsRouteDeps): Hono<Env> {
  const now = deps.now ?? Date.now
  const log = deps.log ?? ((line: string) => console.log(line))
  const limiter = (limit: number): RateLimiter => createRateLimiter([{ limit, windowMs: MIN }], now)
  // a sign-in, a return to the tab every 30 s at most: far below this for any person
  const readLimit = limiter(deps.limits?.read ?? 60)
  // a whole home shares one address: several devices, each asking at most twice a minute
  const readAddressLimit = limiter(deps.limits?.readAddress ?? 240)
  // tokens Jellyfin does not know, per address (the pop-up routes' rule): guessing costs time
  const authFails = limiter(deps.limits?.authFails ?? 20)
  const adminLimit = limiter(deps.limits?.admin ?? 120)
  const app = new Hono<Env>()

  const kit = jsonApi(app, {
    cfg: deps.cfg,
    bodyMax: BODY_MAX,
    tooLarge: { code: 'too_large', message: 'Request too large' },
    cache: 'no-store',
    errors: { log: 'settings', known: (err, c) => (err instanceof CatalogError ? c.json(errorBody(err.code, err.message), err.status) : undefined) },
  })

  const TOO_MANY = 'Too many requests: try again later'
  /** Counts the request; over the limit, the 429. */
  const limited = (c: Context, l: RateLimiter, key: string) => {
    const r = l.hit(key)
    return r.ok ? null : kit.refuse(c, 429, 'rate_limited', TOO_MANY, r.retryAfterS)
  }

  async function body(c: Context): Promise<Record<string, unknown>> {
    const v = await readJsonObject(c)
    if (!v) throw new CatalogError('invalid', 'Send a JSON object')
    return v
  }

  // ---- any signed-in person: the defaults only (no presets, nothing about anyone) ----

  app.get('/defaults', async (c) => {
    // reads per address, before Jellyfin is asked (security review, Q1)
    const byAddress = limited(c, readAddressLimit, limitKey(clientAddress(c, deps.cfg)))
    if (byAddress) return byAddress
    const w = await signedIn(c, { cfg: deps.cfg, checkUser: deps.checkUser, authFails })
    if (!w.ok) return refuseSignedIn(c, w, kit.refuse, { rate_limited: TOO_MANY, unavailable: 'Jellyfin could not be asked', unauthorized: 'Sign in first', forbidden: 'Sign in first' })
    const who = w.person
    const stop = limited(c, readLimit, who.userId)
    if (stop) return stop
    const cat = deps.store.read()
    // values only: who set a default is for administrators
    const defaults: DefaultsAnswer['defaults'] = {}
    for (const [k, d] of Object.entries(cat.defaults)) defaults[k] = { v: d.v, at: d.at, everyone: d.everyone }
    return c.json({ defaults, updatedAt: cat.updatedAt } satisfies DefaultsAnswer)
  })

  // ---- the administrator ----

  app.use(
    '/admin/*',
    adminGate<Env>({
      checkAdmin: deps.checkAdmin,
      refuse: kit.refuse,
      unavailable: { code: 'unavailable', message: 'Jellyfin could not be asked' },
      denied: 'An administrator must be signed in',
      limit: { limiter: adminLimit, message: TOO_MANY },
      onAdmin: (c, id) => c.set('admin', id),
    }),
  )

  app.get('/admin/catalog', (c) => c.json(deps.store.read()))

  /** Every change: the key and who, never values (they are not personal, but the log stays short). */
  const change = async (c: Context<Env>, what: string, fn: (cat: Catalog, t: number) => void) => {
    const t = now()
    await deps.store.mutate((cat) => fn(cat, t))
    log(`settings: ${what} by ${c.get('admin')}`)
    return c.json(deps.store.read())
  }

  app.put('/admin/defaults/:key', async (c) => {
    const key = c.req.param('key')
    const b = await body(c)
    return change(c, `default ${key} set${b.everyone === true ? ' for everyone' : ''}`, (cat, t) => putDefault(cat, key, b, t, c.get('admin')))
  })
  app.delete('/admin/defaults/:key', async (c) => {
    const key = c.req.param('key')
    return change(c, `default ${key} removed`, (cat, t) => removeDefault(cat, key, t))
  })

  return app
}
