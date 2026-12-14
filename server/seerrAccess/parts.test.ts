// Tests of the Seerr access parts: the viewer side never reaches the owner's actor, the one Seerr client (no redirects, always X-Api-User), the sealed key, the user list read once a minute, the allowlist and the configuration checks.
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isInternalHost, loadConfig } from '../config.ts'
import { mintActor } from './actor.ts'
import { createKeyStore } from './keyStore.ts'
import { ownerActor } from './ownerActor.ts'
import { createSeerrClient, SeerrUnavailable } from './seerrClient.ts'
import { createUserDirectory } from './userDirectory.ts'
import { viewerActor } from './viewerActor.ts'
import { autoApproveOf, buildQuery, findRule, scrubUsers } from './viewerRules.ts'

const here = dirname(fileURLToPath(import.meta.url))
const KEY = 'standInKey0000000000000000000000'

/** Every module a file loads at run time (type-only imports are erased), followed through relative imports. */
function runtimeImports(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen
  seen.add(file)
  const src = readFileSync(file, 'utf8')
  for (const m of src.matchAll(/^import\s+(?!type\s)[^'"]*from\s+'(\.[^']+)'/gm)) runtimeImports(resolve(dirname(file), m[1]), seen)
  return seen
}

describe('the owner’s actor stays on the admin side (security review 9, M2)', () => {
  it('is not reachable from the viewer routes, the sign-up routes or the no-password list', () => {
    for (const entry of ['viewerRoutes.ts', 'accessViewerRoutes.ts', '../signup/routes.ts', '../noPasswordList.ts']) {
      const names = [...runtimeImports(join(here, entry))].map((f) => f.replace(/\\/g, '/').split('/').pop())
      expect(names, entry).not.toContain('ownerActor.ts')
      expect(names, entry).not.toContain('grantAccess.ts')
      expect(names, entry).not.toContain('connection.ts')
    }
  })

  it('is reached only from the admin side and the sign-up Requests hook (security review 18, C3)', () => {
    const adminSide = new Set(['accessAdminRoutes.ts', 'connection.ts', 'grantAccess.ts', 'ownerActor.ts', 'serverMode.ts', 'signupGrant.ts', 'personAccess.ts', 'personRoutes.ts'])
    const reaching = readdirSync(here)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .filter((f) => [...runtimeImports(join(here, f))].some((p) => p.replace(/\\/g, '/').endsWith('/ownerActor.ts')))
    for (const f of reaching) expect(adminSide.has(f), f).toBe(true)
    expect(reaching).toContain('signupGrant.ts')
  })

  it('is minted only by its two builders', () => {
    const files = ['accessAdminRoutes.ts', 'accessStore.ts', 'accessViewerRoutes.ts', 'connection.ts', 'grantAccess.ts', 'keyStore.ts', 'seerrClient.ts', 'serverMode.ts', 'signupGrant.ts', 'userDirectory.ts', 'viewerRoutes.ts', 'viewerRules.ts']
    for (const f of files) expect(readFileSync(join(here, f), 'utf8'), f).not.toContain('mintActor')
  })

  it('refuses anything but a plain positive Seerr id, and a hand-made actor', async () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(() => mintActor('viewer', bad)).toThrow()
    expect(() => mintActor('owner', 2)).toThrow()
    expect(() => viewerActor({ seerrUserId: 1, jellyfinUserId: null })).toThrow()
    const c = createSeerrClient({ baseUrl: 'http://seerr.test', key: () => KEY, timeoutMs: 1000, fetchImpl: (async () => Response.json({})) as typeof fetch })
    await expect(c.call({ kind: 'viewer', seerrUserId: 2 }, '/auth/me')).rejects.toThrow('minted')
  })
})

describe('the Seerr client (M1)', () => {
  const seen: Array<{ url: string; init: RequestInit }> = []
  const client = (answer: () => Response) =>
    createSeerrClient({
      baseUrl: 'http://seerr.test/base',
      key: () => KEY,
      timeoutMs: 1000,
      fetchImpl: (async (url: URL, init: RequestInit) => {
        seen.push({ url: String(url), init })
        return answer()
      }) as typeof fetch,
    })

  it('names the user on every call, keeps to SEERR_URL and never follows a redirect', async () => {
    const c = client(() => Response.json({ id: 1 }))
    await c.call(ownerActor(), '/auth/me')
    expect(seen.at(-1)?.url).toBe('http://seerr.test/base/api/v1/auth/me')
    expect(seen.at(-1)?.init.redirect).toBe('manual')
    expect((seen.at(-1)!.init.headers as Record<string, string>)['X-Api-User']).toBe('1')
    await expect(c.call(ownerActor(), '/../settings')).rejects.toThrow('Bad Seerr path')
    await expect(c.call(ownerActor(), '//evil.example/x')).rejects.toThrow('Bad Seerr path')
    const r = client(() => new Response(null, { status: 302, headers: { location: 'http://evil.example/' } }))
    await expect(r.call(ownerActor(), '/auth/me')).rejects.toSatisfy((e) => e instanceof SeerrUnavailable && e.reason === 'redirect')
  })

  it('percent-encodes the query as Seerr accepts it: a space as %20, never a bare "+" (express-openapi-validator refuses reserved characters)', async () => {
    const c = client(() => Response.json({ results: [] }))
    const search = async (query: string) => {
      await c.call(ownerActor(), '/search', { query: new URLSearchParams({ query, page: '1' }) })
      return new URL(seen.at(-1)!.url)
    }
    const he = (s: string) => encodeURIComponent(s)
    const cases: Array<[string, string]> = [
      ['harbor of glass', 'harbor%20of%20glass'],
      ['C+ + D', 'C%2B%20%2B%20D'],
      ['אסקימו לימון', `${he('אסקימו')}%20${he('לימון')}`],
      ["Kumiko, the (Treasure) Hunter's!*", 'Kumiko%2C%20the%20%28Treasure%29%20Hunter%27s%21%2A'],
    ]
    for (const [query, sent] of cases) {
      const url = await search(query)
      expect(url.search).toBe(`?query=${sent}&page=1`)
      // the validator's own list (req.parameter.mutator.ts RESERVED_CHARS), on the raw value as Seerr reads it
      for (const pair of url.search.slice(1).split('&')) expect(pair.split('=')[1]).not.toMatch(/[:/?#[\]@!$&'()*+,;=]/)
      expect(url.searchParams.get('query')).toBe(query)
    }
  })

  it('refuses an answer that is too large or not JSON', async () => {
    const big = createSeerrClient({ baseUrl: 'http://seerr.test', key: () => KEY, timeoutMs: 1000, maxAnswerBytes: 10, fetchImpl: (async () => Response.json({ a: 'x'.repeat(50) })) as typeof fetch })
    await expect(big.call(ownerActor(), '/status')).rejects.toSatisfy((e) => e instanceof SeerrUnavailable && e.reason === 'too_large')
    const html = client(() => new Response('<html>', { status: 200 }))
    await expect(html.call(ownerActor(), '/status')).rejects.toSatisfy((e) => e instanceof SeerrUnavailable && e.reason === 'not_json')
  })
})

describe('the key store (Q3)', () => {
  const secret = Buffer.alloc(32, 3)
  it('seals a panel key, prefers the environment’s, and treats a broken file as no key', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ww-seerr-key-'))
    const k = createKeyStore({ envKey: null, secret, dataDir: dir })
    expect(k.current()).toBeNull()
    await k.save(KEY, 'admin')
    expect(k.current()).toBe(KEY)
    expect(readFileSync(join(dir, 'seerr.json'), 'utf8')).not.toContain(KEY)
    // another secret cannot open it: no key, no crash
    expect(createKeyStore({ envKey: null, secret: Buffer.alloc(32, 4), dataDir: dir }).current()).toBeNull()
    const file = JSON.parse(readFileSync(join(dir, 'seerr.json'), 'utf8')) as { data: { sealed: string } }
    file.data.sealed = file.data.sealed.slice(0, -2) + 'AA'
    writeFileSync(join(dir, 'seerr.json'), JSON.stringify(file))
    expect(createKeyStore({ envKey: null, secret, dataDir: dir }).current()).toBeNull()
    expect(createKeyStore({ envKey: 'envKey0000000000000000', secret, dataDir: dir }).current()).toBe('envKey0000000000000000')
  })

  it('still opens a key sealed before the sign-up and Seerr-key sealers became one (refactor wave 2)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ww-seerr-key-'))
    const sealed = 'v1.eVzDBXOoobp3VOsn.ZZpDc62aCmVvqvQvE64jOQ.28_Oj0FqyMrGCGjgHllsidkOcDwVzMuEIw6cWN76RpllEQ'
    writeFileSync(join(dir, 'seerr.json'), JSON.stringify({ version: 1, data: { sealed, savedAt: '2026-12-11T00:00:00.000Z', savedBy: 'admin' } }))
    expect(createKeyStore({ envKey: null, secret: Buffer.alloc(32, 7), dataDir: dir }).current()).toBe('abcdefghijklmnopQRSTUVWX0123456789')
  })
})

describe('the user list', () => {
  it('is read at most once a minute for everyone, and matches lowercase 32-hex ids exactly once', async () => {
    let reads = 0
    let t = 0
    const d = createUserDirectory({
      now: () => t,
      listUsers: async () => {
        reads++
        return [
          { id: 2, jellyfinUserId: 'A1'.repeat(16) },
          { id: 4, jellyfinUserId: 'e5'.repeat(16) },
          { id: 5, jellyfinUserId: 'E5'.repeat(16) },
        ]
      },
    })
    expect((await d.match('a1'.repeat(16))).kind).toBe('one')
    expect((await d.match('b0'.repeat(16))).kind).toBe('none')
    expect(await d.match('e5'.repeat(16))).toEqual({ kind: 'many', count: 2 })
    expect(reads).toBe(1)
    t += 61_000
    await d.match('b0'.repeat(16))
    expect(reads).toBe(2)
    expect(d.stats()).toEqual({ loaded: true, users: 3, duplicateLinks: 1 })
  })
})

describe('the allowlist', () => {
  it('knows the routes the app uses and nothing else', () => {
    expect(findRule('GET', '/movie/603')?.id).toBe(603)
    expect(findRule('GET', '/settings/main')).toBeNull()
    expect(findRule('DELETE', '/user/2')).toBeNull()
    expect(findRule('GET', '/movie/603%2F..')).toBeNull()
    const discover = findRule('GET', '/discover/movies')!
    expect(buildQuery(discover.rule, new URLSearchParams('page=1&genre=28,12&sortBy=popularity.desc&certification=PG|PG-13&certificationCountry=US'))?.toString()).toBe(
      'page=1&genre=28%2C12&sortBy=popularity.desc&certification=PG%7CPG-13&certificationCountry=US',
    )
    expect(buildQuery(discover.rule, new URLSearchParams('page=1&page=2'))).toBeNull()
  })

  it('never shows an e-mail that Seerr put in place of a name', () => {
    expect(scrubUsers({ requestedBy: { id: 4, email: 'a@b.test', displayName: 'a@b.test', avatar: null } }, 2)).toEqual({ requestedBy: { id: 4, displayName: null, avatar: null } })
  })

  it('cuts nested user records and leaves everything else', () => {
    const v = scrubUsers({ results: [{ id: 9, title: 'x', requestedBy: { id: 1, email: 'a@b', permissions: 2, displayName: 'O', avatar: '/a' } }] }, 2)
    expect(v).toEqual({ results: [{ id: 9, title: 'x', requestedBy: { id: 1, displayName: 'O', avatar: '/a' } }] })
  })

  it('reads auto-approval the way Seerr does', () => {
    expect(autoApproveOf(32)).toBe('none')
    expect(autoApproveOf(32 | 256)).toBe('movies')
    expect(autoApproveOf(2)).toBe('all')
  })
})

describe('the configuration', () => {
  const dist = mkdtempSync(join(tmpdir(), 'ww-seerr-cfg-'))
  const base = { DIST_DIR: dist, DATA_DIR: join(dist, '..', 'ww-seerr-cfg-data'), JELLYFIN_URL: 'http://jf.internal:8096', SEERR_SERVER_MODE: '1', SEERR_API_KEY: KEY }
  it('needs Seerr inside this network or over https, and a key or a secret to seal one', () => {
    expect(loadConfig({ ...base, SEERR_URL: 'http://seerr:5055' }).seerrServer?.envKey).toBe(KEY)
    expect(() => loadConfig({ ...base, SEERR_URL: 'http://seerr.example.com' })).toThrow('https')
    expect(loadConfig({ ...base, SEERR_URL: 'https://seerr.example.com' }).seerrServer).toBeTruthy()
    expect(() => loadConfig({ ...base, SEERR_URL: 'http://seerr:5055', SEERR_API_KEY: '' })).toThrow('SIGNUP_SECRET')
    const bad = (() => {
      try {
        loadConfig({ ...base, SEERR_URL: 'http://seerr:5055', SEERR_API_KEY: 'not a key!' })
      } catch (e) {
        return (e as Error).message
      }
      return ''
    })()
    expect(bad).toContain('does not look like')
    expect(bad).not.toContain('not a key!')
  })

  it('shows administrators an address without any user:password part', () => {
    expect(loadConfig({ ...base, SEERR_URL: 'http://someone:secret@seerr:5055/' }).seerrUrl).toBe('http://seerr:5055')
  })

  it('tells internal hosts apart', () => {
    for (const h of ['seerr', 'localhost', '192.168.7.5', '10.0.0.2', 'seerr.lan', 'box.home.arpa']) expect(isInternalHost(h), h).toBe(true)
    for (const h of ['seerr.example.com', '8.8.8.8']) expect(isInternalHost(h), h).toBe(false)
  })
})
