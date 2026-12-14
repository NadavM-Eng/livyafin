// Puts "Request content without a Seerr sign-in" together when SEERR_SERVER_MODE is on: the key store, the one Seerr client, the user list, the connection check, and the three routers (viewer, asks, admin).
import { createAdminCheck, type AdminCheck } from '../adminCheck.ts'
import type { ServerConfig } from '../config.ts'
import { openJsonStore } from '../dataStore.ts'
import { createUserCheck, type UserCheck } from '../qcPopup/userCheck.ts'
import { createSignupEvents } from '../signup/events.ts'
import { createAccessAdminRoutes } from './accessAdminRoutes.ts'
import { reviveAccessData, type AccessData } from './accessStore.ts'
import { createAccessViewerRoutes } from './accessViewerRoutes.ts'
import { createConnection } from './connection.ts'
import { createGrant } from './grantAccess.ts'
import { createSignupGrant } from './signupGrant.ts'
import { createPersonAccess } from './personAccess.ts'
import { createKeyStore } from './keyStore.ts'
import { ownerActor } from './ownerActor.ts'
import { createSeerrClient, type SeerrClient } from './seerrClient.ts'
import { createUserDirectory, type SeerrUserLink } from './userDirectory.ts'
import { createSeerrViewerRoutes } from './viewerRoutes.ts'

/** Design: docs/spec/auth/seerr-no-sign-in-plan.md. Only this file and the admin side join the owner's actor to anything. */

const PAGE = 100
const MAX_PAGES = 50

/** Seerr's whole user list, as its owner (any signed-in user may read it; only ids and Jellyfin links are kept). */
export async function listSeerrUsers(client: SeerrClient): Promise<SeerrUserLink[]> {
  const owner = ownerActor()
  const out: SeerrUserLink[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = await client.call(owner, '/user', { query: new URLSearchParams({ take: String(PAGE), skip: String(page * PAGE), sort: 'created' }) })
    if (r.status !== 200) throw new Error(`Seerr user list: ${r.status}`)
    const d = (r.data ?? {}) as { results?: unknown; pageInfo?: { pages?: unknown } }
    const results = Array.isArray(d.results) ? d.results : []
    for (const u of results) {
      const x = (u ?? {}) as { id?: unknown; jellyfinUserId?: unknown }
      if (typeof x.id === 'number') out.push({ id: x.id, jellyfinUserId: typeof x.jellyfinUserId === 'string' ? x.jellyfinUserId : null })
    }
    const pages = typeof d.pageInfo?.pages === 'number' ? d.pageInfo.pages : 1
    if (results.length < PAGE || page + 1 >= pages) break
  }
  return out
}

export interface SeerrServerModeOptions {
  /** On the list of accounts left without a password (server/noPasswordList.ts): refused everywhere here. */
  noPassword: (jellyfinUserId: string) => boolean
  /** The server's one user and administrator check (app.ts); built here when not given. */
  checks?: { checkUser: UserCheck; checkAdmin: AdminCheck }
  fetchImpl?: typeof fetch
  now?: () => number
}

export function createSeerrServerMode(cfg: ServerConfig, o: SeerrServerModeOptions) {
  const s = cfg.seerrServer
  if (!s || !cfg.seerrUrl || !cfg.dataDir) return null
  const now = o.now ?? Date.now
  const keys = createKeyStore({ envKey: s.envKey, secret: s.secret, dataDir: cfg.dataDir, now })
  const client = createSeerrClient({ baseUrl: cfg.seerrUrl, key: () => keys.current(), timeoutMs: Math.min(cfg.upstreamTimeoutMs, 15_000), fetchImpl: o.fetchImpl })
  const directory = createUserDirectory({ listUsers: () => listSeerrUsers(client), now })
  const connection = createConnection({ client, keys, directory, address: cfg.seerrUrl, now })
  const connectionState = async () => (await connection.current()).state
  const store = openJsonStore<AccessData>({ dir: cfg.dataDir, name: 'seerr-access.json', init: () => ({ asks: [] }), revive: reviveAccessData })
  const noPassword = o.noPassword
  const { checkUser, checkAdmin } = o.checks ?? {
    checkUser: createUserCheck({ jellyfinUrl: s.jellyfinInternalUrl, fetchImpl: o.fetchImpl, now }),
    checkAdmin: createAdminCheck({ jellyfinUrl: s.jellyfinInternalUrl, fetchImpl: o.fetchImpl, now }),
  }
  const events = createSignupEvents({ version: () => store.version(), statusOf: async () => null, checkAdmin, now })
  const grant = createGrant({ client, directory, jellyfinUrl: s.jellyfinInternalUrl, noPassword, fetchImpl: o.fetchImpl })
  const routeCfg = { trustProxy: cfg.trustProxy }
  return {
    viewer: createSeerrViewerRoutes({ cfg: routeCfg, checkUser, client, directory, connectionState, noPassword, now }),
    access: createAccessViewerRoutes({ cfg: routeCfg, checkUser, store, directory, client, connectionState, poke: () => events.poke(), noPassword, now }),
    admin: createAccessAdminRoutes({ cfg: routeCfg, checkAdmin, store, keys, connection, grant, person: createPersonAccess({ client, directory, jellyfinPerson: grant.person }), events, now }),
    /** The sign-up "Requests" tick, given when the person finishes (server/signup/routes.ts afterDone). */
    afterSignupDone: createSignupGrant({ grant, store, connectionState, noPassword, poke: () => events.poke(), now }),
    /** Where the key comes from, for the start-up line (never the key). */
    keySource: () => keys.source(),
    closeStreams: () => events.closeAll(),
  }
}
