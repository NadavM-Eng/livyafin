// Our real sign-up routes (server/signup) on a folder of their own, for the development stack and tests: the made-up requests sealed through the real secrets, a request put in with a known ticket, and stand-in administrators.
import { randomBytes } from 'node:crypto'
import { tokenFromAuthorization, type AdminCheck } from '../../server/adminCheck.ts'
import { openJsonStore } from '../../server/dataStore.ts'
import { createBotCheck } from '../../server/signup/botCheck.ts'
import { noMail } from '../../server/signup/mail.ts'
import { createSignupRoutes, reviveSignupData, type SignupRouteDeps } from '../../server/signup/routes.ts'
import { createSignupSecrets } from '../../server/signup/secrets.ts'
import { blankRecord, type SignupData, type SignupRecord } from '../../src/api/signup/engine.ts'
import { FIXTURE_ADMIN, fixtureSeeds, fixtureSettings } from '../../src/api/signup/fixtures.ts'
import type { RequestKind, SignupSettings } from '../../src/api/signup/types.ts'

export interface SignupStackOptions {
  /** As the server's own configuration gives it (server/config.ts): the secret seals, `publicUrl` is where set-up links point. */
  cfg: SignupRouteDeps['cfg']
  /** Where signup.json is kept. */
  dataDir: string
  /** Who an administrator is for any token that is not a stand-in's (the development stack: the throwaway Jellyfin). */
  checkAdmin: AdminCheck
  afterDone?: SignupRouteDeps['afterDone']
  log?: SignupRouteDeps['log']
}

/** A request put straight in (e2e: a reset for a throwaway account; tests), whatever the settings say. */
export interface AddedRequest {
  kind?: RequestKind
  username: string
  language?: string
  note?: string
  deviceId?: string | null
  deviceName?: string | null
}

export function createSignupStack(o: SignupStackOptions) {
  const secrets = createSignupSecrets(o.cfg.signup.secret)
  const store = openJsonStore<SignupData>({ dir: o.dataDir, name: 'signup.json', init: () => ({ settings: fixtureSettings(), requests: [] }), revive: reviveSignupData })
  /** Stand-in administrators: random tokens that never leave this process, each standing for an administrator id. */
  const admins = new Map<string, string>()
  const checkAdmin: AdminCheck = async (authorization) => {
    const id = admins.get(tokenFromAuthorization(authorization) ?? '')
    return id ? { ok: true, userId: id } : o.checkAdmin(authorization)
  }
  const build = () =>
    createSignupRoutes({
      cfg: o.cfg,
      store,
      secrets,
      botCheck: createBotCheck({ secret: secrets.altchaSecret, keySecret: secrets.altchaKeySecret }),
      checkAdmin,
      mailer: noMail,
      afterDone: o.afterDone,
      log: o.log,
    })
  let routes = build()
  // every engine call tells the live streams when the data changed: a write made here is followed by the cheapest one
  const tellStreams = async () => void (await routes.request('/info'))

  /** A made-up request as the real server keeps it: secrets sealed or digested, the fixture administrator as `adminId`. */
  function stored(r: SignupRecord, adminId: string | undefined): SignupRecord {
    const admin = (by: string | null) => (by === FIXTURE_ADMIN && adminId ? adminId : by)
    return {
      ...r,
      email: r.email && secrets.seal(r.email),
      emailKey: r.email && secrets.emailKey(r.email.toLowerCase()),
      oneTimePassword: r.oneTimePassword && secrets.seal(r.oneTimePassword),
      ticketKey: r.ticketKey && secrets.ticketKey(r.ticketKey),
      lease: r.lease && { ...r.lease, by: admin(r.lease.by) ?? r.lease.by },
      decidedBy: admin(r.decidedBy),
    }
  }

  return {
    /** The routes, as mounted at /wh-api/signup. */
    routes: () => routes,
    /** An Authorization header the routes take as administrator `adminId` (this process only). */
    adminAuthorization(adminId: string): string {
      const token = randomBytes(24).toString('base64url')
      admins.set(token, adminId)
      return `MediaBrowser Token="${token}"`
    },
    /** The fixture settings (closed) changed by `settings`, and the made-up requests or none; fresh rate limits. */
    async reset(r: { fixtures?: boolean; adminId?: string; settings?: Partial<SignupSettings> } = {}) {
      await store.mutate((d) => {
        d.settings = { ...fixtureSettings(), ...r.settings, version: d.settings.version + 1 }
        d.requests = r.fixtures ? fixtureSeeds(Date.now()).map((s) => stored(s, r.adminId)) : []
      })
      routes = build()
    },
    async add(req: AddedRequest): Promise<{ id: string; ticket: string }> {
      const ticket = randomBytes(32).toString('base64url')
      const r = blankRecord({
        id: randomBytes(16).toString('hex'),
        kind: req.kind ?? 'signup',
        state: 'pending',
        createdAt: Date.now(),
        username: req.username.normalize('NFC'),
        language: req.language ?? 'en',
        note: req.note ?? '',
        deviceId: req.deviceId ?? null,
        deviceName: req.deviceName ?? null,
        ticketKey: secrets.ticketKey(ticket),
      })
      await store.mutate((d) => void d.requests.push(r))
      await tellStreams()
      return { id: r.id, ticket }
    },
  }
}
