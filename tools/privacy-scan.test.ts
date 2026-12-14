// The privacy scan finds every kind, owner terms and local secrets (in text, names, UTF-16 and binary bytes, and commit messages), keeps quiet on allowed values and files, never allows a term, and returns no values.
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, expect, it } from 'vitest'
import { envSecrets, KINDS, ownerTerms, parseAllow, scanFolder, scanRevs } from './privacy-scan.mjs'

let dir = ''
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

// The fake values are put together at run time, so this file itself gives the scan nothing to find.
const at = '@'
const winPath = 'C:' + '\\Users\\someone\\project'
const planted: [string, string | Buffer][] = [
  ['key.pem', '-----BEGIN ' + 'OPENSSH PRIVATE KEY-----'],
  ['ci.yml', `auth: ${'gh' + 'p_' + 'A1b2'.repeat(6)}`],
  ['config.ts', `const api_key = "${'0123456789abcdef'.repeat(2)}"`],
  ['login.ts', `const adminPassword = '${'pass' + '-word-9'}'`],
  ['client.ts', `headers: { Authorization: 'Bearer ${'Zx9'.repeat(8)}' }`],
  ['.env.production', 'SEERR_' + 'PASSWORD=hunter2'],
  ['net.md', `The server is at ${['192', '168', '7', '21'].join('.')}.`],
  ['vpn.md', `Over the tunnel: ${[100, 101, 2, 3].join('.')} and ${'fd' + '12:3456:789a::1'}.`],
  ['wan.md', `The router answers at ${[8, 26, 154, 17].join('.')}.`],
  ['tail.md', `Reach it as ${'myhost.tail' + 'net-x.ts' + '.net'}.`],
  ['notes/paths.md', `Copied from ${winPath} and ${'/home/' + 'someone/src'}.`],
  ['long.txt', '\\\\?\\' + 'C:' + '\\Users\\someone\\x'],
  ['pic2.png', Buffer.concat([Buffer.from([0, 0]), Buffer.from('C:' + '\\Users\\jdoe', 'utf16le')])],
  ['escaped.ts', `const env = 'PORT=1\\n${'D:' + '\\Work\\data'}'`],
  ['contact.txt', `Write to fake.person${at}mail-host.net`],
  ['link.html', `<a href="mailto:other.person${'%' + '40'}mail-host.net">`],
  ['wide.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`Reply to wide.person${at}mail-host.net`, 'utf16le')])],
  // the term runs straight into a letter byte, as a PNG text chunk into its checksum: in binary bytes it still counts
  ['pic.png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0]), Buffer.from('tEXtAuthor\0Acme-Home-Server', 'latin1'), Buffer.from(winPath, 'utf16le')])],
  ['readme.md', 'Served by Acme-Home-Server.'],
  ['acme-home-server/notes.txt', 'Nothing to find in here.'],
  ['setup.md', `Sign in with ${'Sekret-' + '42X'}.`],
  ['ok.md', `Mail admin${at}example.org, the documented address.`],
  // not hits: a regex escape before a colon, a code object entry, and a short drive shape that turns up in picture bytes
  ['quiet.ts', 'expect(t).toMatch(/\\d:\\d\\d/)\n  ' + 'SEERR_' + 'URL: SEERR,'],
  ['noise.bin', Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from('q:' + '\\zx' + '\x00\x07', 'latin1')])],
]

function plant() {
  dir = mkdtempSync(join(tmpdir(), 'privacy-scan-'))
  for (const [file, text] of planted) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  return [...ownerTerms('# a comment\nacme-home-server'), ...envSecrets('TEST_JELLYFIN_' + 'PASSWORD=Sekret-' + '42x\nSHORT_KEY=abc')]
}

it('finds each kind, terms and local secrets in text, names, UTF-16 and binary bytes, allows by value and by file, and returns no values', () => {
  const terms = plant()
  const hits = scanFolder(dir, { terms, allow: parseAllow('email @example\\.org$\nprivate-ip net.md .') })
  expect(new Set(hits.map((h) => h.kind))).toEqual(new Set([...Object.keys(KINDS), 'owner-term 1', 'local-secret TEST_JELLYFIN_PASSWORD']))
  const of = (file: string) => hits.filter((h) => h.file === file).map((h) => `${h.line} ${h.kind}`)
  expect(of('vpn.md')).toEqual(['1 private-ip', '1 private-ip'])
  expect(of('notes/paths.md')).toEqual(['1 machine-path', '1 machine-path'])
  expect(of('escaped.ts')).toEqual(['1 machine-path'])
  expect(of('long.txt')).toEqual(['1 machine-path'])
  expect(of('pic2.png')).toEqual(['binary machine-path'])
  expect(of('link.html')).toEqual(['1 email'])
  expect(of('wide.txt')).toEqual(['1 email'])
  expect(of('pic.png')).toEqual(['binary owner-term 1', 'binary machine-path'])
  expect(of('acme-home-server/notes.txt')).toEqual(['0 owner-term 1'])
  expect(of('net.md')).toEqual([])
  expect(of('ok.md')).toEqual([])
  expect(of('quiet.ts')).toEqual([])
  expect(of('noise.bin')).toEqual([])
  expect(JSON.stringify(hits)).not.toMatch(/hunter2|word-9|sekret|someone|168|person|0123456789abcdef|A1b2/i)
  expect(() => parseAllow('token **/*.ts .')).toThrow()
})

it('never allows an owner term or a local secret, and keys and tokens only as one exact value', () => {
  const terms = plant()
  const exactOnly = ['private-key', 'known-token', 'token', 'authorization', 'public-ip']
  for (const k of exactOnly) {
    expect(() => parseAllow(`${k} .`)).toThrow()
    expect(() => parseAllow(`${k} ^.*$`)).toThrow()
    expect(() => parseAllow(`${k} ^\\w\\w\\w\\w\\w\\w\\w\\w$`)).toThrow()
  }
  expect(parseAllow('token ^fake_token_for_docs$\npublic-ip ^8\\.8\\.8\\.8$')).toHaveLength(2)
  expect(envSecrets('TESTSRV_ADMIN_USER=someadmin\nX_TOKEN=abcdef12 # a note\nY_KEY="quoted # kept"').map((t) => t.value)).toEqual(['abcdef12', 'quoted # kept'])
  const everything = [...Object.keys(KINDS).filter((k) => !exactOnly.includes(k)), 'owner-term', 'local-secret'].map((k) => `${k} .`).join('\n')
  const kinds = new Set(scanFolder(dir, { terms, allow: parseAllow(everything) }).map((h) => h.kind))
  expect(kinds).toEqual(new Set([...exactOnly, 'owner-term 1', 'local-secret TEST_JELLYFIN_PASSWORD']))
})

it('in history mode checks the message and every path of a shared blob, with per-file rules per path', () => {
  dir = mkdtempSync(join(tmpdir(), 'privacy-scan-git-'))
  const ip = ['192', '168', '7', '21'].join('.')
  for (const [file, text] of [['a/empty.txt', ''], ['b/acme-home-server.txt', ''], ['src/net.test.ts', ip], ['docs/net.md', ip]]) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  const git = (...args: string[]) => expect(spawnSync('git', args, { cwd: dir }).status).toBe(0)
  git('init', '-q')
  git('add', '-A')
  git('-c', 'user.name=Pat', '-c', `user.email=pat${at}example.org`, 'commit', '-qm', 'Notes for Acme-Home-Server')
  const hits = scanRevs(['HEAD'], { terms: ownerTerms('acme-home-server'), allow: parseAllow('email @example\\.org$\nprivate-ip **/*.test.ts .') }, dir)
  expect(hits.map((h) => `${h.file}:${h.line}: ${h.kind}`).sort()).toEqual(['HEAD (message):5: owner-term 1', 'b/acme-home-server.txt:0: owner-term 1', 'docs/net.md:1: private-ip'])
})

it('the real allowlist lets placeholders and fake drives through, never a named user folder or a long path, and gives no hit itself', () => {
  dir = mkdtempSync(join(tmpdir(), 'privacy-scan-allow-'))
  const allowText = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'privacy-allow.txt'), 'utf8')
  const probes: [string, string][] = [
    ['named.md', 'C:' + '\\Users\\you.jane\\notes'],
    ['long.md', '\\\\?\\' + 'C:' + '\\Users\\someone\\x'],
    ['you.md', 'C:' + '\\Users\\you\\AppData\\Local'],
    ['fake.md', 'Z:' + '\\Media\\Films'],
    // its own rules must not read as what they allow (the file is scanned like any other)
    ['tools/privacy-allow.txt', allowText],
  ]
  mkdirSync(join(dir, 'tools'))
  for (const [file, text] of probes) writeFileSync(join(dir, file), `${text}\n`)
  expect(scanFolder(dir, { terms: [], allow: parseAllow(allowText) }).map((h) => h.file).sort()).toEqual(['long.md', 'named.md'])
})

it("an owner term's letter end joins no letter and its digit end no digit, a lower-to-upper case change is an end, and a punctuation end joins anything", () => {
  dir = mkdtempSync(join(tmpdir(), 'privacy-scan-words-'))
  // one case per line; the hits expected, as "line kind"
  const texts: [string, string[], string[]][] = [
    // inside a longer word, or an all-caps one: not the name
    ['inside.md', ['A pattern', 'a spat', 'SPAT', 'PATTERN', 'host90'], []],
    // glued to a number, or in camelCase: still the name (and a term's digit end next to a letter)
    ['joined.md', ['Pat1990', 'desktop-pat01', '2pat', 'myPat', 'PatPhone', 'host9a'], [...[1, 2, 3, 4, 5].map((n) => `${n} owner-term 1`), '6 owner-term 4']],
    ['alone.md', ['Signed, Pat.', '(pat) and pat-x', 'q=%70at'], [1, 2, 3].map((n) => `${n} owner-term 1`)],
    // Hebrew joins a prefix ("to", "and") to the name
    ['hebrew.md', ['ל' + 'pat'], ['1 owner-term 1']],
    ['address.md', [`at ${['10', '20', '30', '40'].join('.')}`, `at ${['110', '20', '30', '4'].join('.')}`], ['1 owner-term 2']],
    ['path.md', ['Z:' + '\\Users\\pat\\notes'], ['1 owner-term 1', '1 owner-term 3']],
  ]
  for (const [file, text] of texts) writeFileSync(join(dir, file), `${text.join('\n')}\n`)
  const terms = ownerTerms(['Pat', ['10', '20', '30', ''].join('.'), 'z:' + '\\users\\pat', 'host9'].join('\n'))
  const hits = scanFolder(dir, { terms, allow: [] }).filter((h) => h.kind.startsWith('owner-term'))
  for (const [file, , want] of texts) expect(hits.filter((h) => h.file === file).map((h) => `${h.line} ${h.kind}`), file).toEqual(want)
})

it('in folder mode a work tree is scanned as git add -A would publish it, by repo path, also from a subfolder; an ignored copy inside is walked', () => {
  dir = mkdtempSync(join(tmpdir(), 'privacy-scan-tree-'))
  const route = `fetch('${'/Users/' + 'u1'}/Policy')\n`
  const files = { '.gitignore': 'copy/\ntools/local.txt\n', 'tools/a.test.ts': route, 'tools/b.ts': route, 'tools/gone.ts': route, 'tools/local.txt': route, 'copy/tools/a.test.ts': route, 'copy/tools/b.ts': route }
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  for (const args of [['init', '-q'], ['add', '-A']]) expect(spawnSync('git', args, { cwd: dir }).status).toBe(0)
  // not yet added, not ignored: the next git add -A publishes it; deleted but still in the index: it publishes nothing
  writeFileSync(join(dir, 'tools', 'new.ts'), route)
  rmSync(join(dir, 'tools', 'gone.ts'))
  const opts = { terms: [], allow: parseAllow(`machine-path tools/a.test.ts ^${'/Users/' + 'u1'}$`) }
  const scan = (folder: string) => scanFolder(folder, opts).map((h) => `${h.file}:${h.line}`).sort()
  // a file keeps its rule and an ignored one is left out, whichever folder of the tree is named and however its letters are cased
  for (const folder of [dir, join(dir, 'tools'), ...(process.platform === 'win32' ? [dir.toUpperCase()] : [])]) expect(scan(folder)).toEqual(['tools/b.ts:1', 'tools/new.ts:1'])
  // an ignored copy (a release tree unpacked inside the work tree) is every file, by its path in the copy
  expect(scan(join(dir, 'copy'))).toEqual(['tools/b.ts:1'])
})

it('the pre-push hook stops a public push whose middle commit held a secret, and lets the private push through', () => {
  dir = mkdtempSync(join(tmpdir(), 'privacy-scan-hook-'))
  const work = join(dir, 'work')
  const git = (args: string[], cwd = work) => spawnSync('git', args, { cwd, encoding: 'utf8' })
  for (const bare of ['public.git', 'private.git']) expect(git(['init', '-q', '--bare', join(dir, bare)], dir).status).toBe(0)
  mkdirSync(join(work, 'tools'), { recursive: true })
  mkdirSync(join(work, '.githooks'))
  mkdirSync(join(work, 'dev', 'local'), { recursive: true })
  expect(git(['init', '-q']).status).toBe(0)
  // the hook and the scanner as they are in this tree, with a fake owner term
  const here = dirname(fileURLToPath(import.meta.url))
  for (const f of ['privacy-scan.mjs', 'privacy-allow.txt']) copyFileSync(join(here, f), join(work, 'tools', f))
  copyFileSync(join(here, '..', '.githooks', 'pre-push'), join(work, '.githooks', 'pre-push'))
  chmodSync(join(work, '.githooks', 'pre-push'), 0o755)
  writeFileSync(join(work, 'dev', 'local', 'privacy-terms.txt'), 'acme-home-server\n')
  writeFileSync(join(work, '.gitignore'), 'dev/local/\n')
  writeFileSync(join(work, 'README.md'), 'A clean project.\n')
  const commit = (message: string) => {
    expect(git(['add', '-A']).status).toBe(0)
    expect(git(['-c', 'user.name=Pat', '-c', `user.email=pat${at}example.org`, 'commit', '-qm', message]).status).toBe(0)
  }
  commit('first')
  writeFileSync(join(work, 'key.pem'), '-----BEGIN ' + 'OPENSSH PRIVATE KEY-----\n')
  commit('add a key by mistake')
  rmSync(join(work, 'key.pem'))
  commit('remove it again')
  expect(git(['remote', 'add', 'origin', join(dir, 'public.git')]).status).toBe(0)
  expect(git(['remote', 'add', 'private', join(dir, 'private.git')]).status).toBe(0)
  // a second name for the public repository
  expect(git(['remote', 'add', 'mirror', join(dir, 'public.git')]).status).toBe(0)
  expect(git(['config', 'core.hooksPath', '.githooks']).status).toBe(0)

  // every push is scanned until the private URL is named in local config
  expect(git(['push', 'private', 'HEAD:refs/heads/main']).status).not.toBe(0)
  expect(git(['config', 'privacyscan.skipUrl', join(dir, 'private.git')]).status).toBe(0)
  const toPrivate = git(['push', 'private', 'HEAD:refs/heads/main'])
  expect(toPrivate.status, toPrivate.stderr).toBe(0)
  // the tip is clean: only scanning every outgoing commit finds the key
  const toPublic = git(['push', 'origin', 'HEAD:refs/heads/main'])
  expect(toPublic.status).not.toBe(0)
  expect(`${toPublic.stdout}${toPublic.stderr}`).toMatch(/key\.pem:1: private-key/)
  expect(git(['push', 'mirror', 'HEAD:refs/heads/main']).status).not.toBe(0)
  // naming the public URL as the one to skip skips nothing
  expect(git(['config', 'privacyscan.skipUrl', join(dir, 'public.git')]).status).toBe(0)
  expect(git(['push', 'origin', 'HEAD:refs/heads/main']).status).not.toBe(0)
  expect(git(['rev-parse', '--verify', '-q', 'refs/heads/main'], join(dir, 'public.git')).status).not.toBe(0)
  // an annotated tag's own message travels too
  expect(git(['-c', 'user.name=Pat', '-c', `user.email=pat${at}example.org`, 'tag', '-a', 'v1', 'HEAD~2', '-m', 'Built on Acme-Home-Server']).status).toBe(0)
  const tag = git(['push', 'origin', 'refs/tags/v1'])
  expect(tag.status).not.toBe(0)
  expect(`${tag.stdout}${tag.stderr}`).toMatch(/v1 \(message\):\d+: owner-term 1|[0-9a-f]{40} \(message\):\d+: owner-term 1/)
  // 18 git commands, 6 of them pushes that run the hook's scan: under 3 s alone, past the default 5 s in a full parallel run
}, 30_000)
