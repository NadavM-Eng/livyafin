// Privacy scan of what goes public: finds secrets and private details and reports file:line: kind, never the value found.
//
//   node tools/privacy-scan.mjs <folder>     what git add -A would publish from a work tree's folder (by repo path), or every file of a plain folder
//   node tools/privacy-scan.mjs <rev>...     each revision's message and author lines, and every file in its tree
//   node tools/privacy-scan.mjs --pushed     the pre-push hook (.githooks/pre-push): every commit on stdin's refs that origin lacks
// File names are checked too (line 0). UTF-16 text is decoded by its byte-order mark; other binary files (pictures) are
// checked for owner terms, local secrets and machine paths in their raw bytes (line "binary").
// Terms that are never allowed: the owner's own, from dev/local/privacy-terms.txt (git-ignored, one per line, # for
// comments), and the secret values of every git-ignored env file in the work tree, found and read at run time, never printed.
// Known harmless hits: tools/privacy-allow.txt. Exit 0 when clean, 1 on any hit, 2 when it cannot scan or has no owner terms.
import { spawnSync } from 'node:child_process'
import { lstatSync, readdirSync, readFileSync, readlinkSync, statSync } from 'node:fs'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TERMS = join(ROOT, 'dev', 'local', 'privacy-terms.txt')
const ALLOW = join(ROOT, 'tools', 'privacy-allow.txt')

/** What each kind looks like on one line; the first group, else the whole match, is the value the allowlist judges. */
export const KINDS = {
  'private-key': /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  'known-token':
    /\b(?:gh[opusr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|npm_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[abpors]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*)/g,
  token: /(?:api[_-]?key|access[_-]?key|token|secret|password|passwd)\b["']?\s*[:=]\s*["']?((?=[A-Za-z0-9+/_-]*\d)[A-Za-z0-9+/_-]{24,}={0,2})/gi,
  password: /(?:password|passwd|pwd|secret)\b["']?\s*[:=]\s*["'`]([^"'`\s]{8,})["'`]/gi,
  authorization: /\bAuthorization\b["']?\s*[:=]\s*["'`]?(?:Bearer|Basic|MediaBrowser)\s+([A-Za-z0-9._~+/=-]{16,})/gi,
  'env-value': /^(?![^=]*:[^=]*,\s*$)\s*(?:export\s+|ENV\s+|-\s+)?([A-Z][A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|KEY|USER|EMAIL|URL|HOST)\s*[=:]\s*["']?[^\s$<#"'][^\s]*)/g,
  'private-ip':
    /(?<![\d.])(10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])(?:\.\d{1,3}){2})(?!\.?\d)|(?<![\w:])(fd[0-9a-f]{2}(?::[0-9a-f]{0,4}){2,7})(?![\w:])/gi,
  'public-ip': /(?<![\w.])(?<![A-Za-z]\/)((?:\d{1,3}\.){3}\d{1,3})(?!\.?\d)/g,
  tailnet: /\b([a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net)\b/gi,
  'machine-path': /(?:(?<=\\[ntr])|(?<![A-Za-z0-9\\])|(?<=\\)(?![dwsbDWSB]))([A-Za-z]:(?:\\\\?|\/)[A-Za-z0-9_.$-][^\s"'`<>|;,)]*|\/(?:home|Users)\/[A-Za-z0-9_.-]+)/g,
  email: /([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g,
}

/** In binary bytes only a path with two folder parts counts: shorter drive-letter shapes turn up by chance in picture data. */
const BINARY_PATH = /(?:(?<![A-Za-z0-9\\])|(?<=\\)(?![dwsbDWSB]))([A-Za-z]:[\\/](?:[A-Za-z0-9 _.$-]{2,}[\\/]){2,}|[A-Za-z]:[\\/]Users[\\/][A-Za-z0-9_.$-]{2,}|\/(?:home|Users)\/[A-Za-z][A-Za-z0-9_.-]+\/)/g

/** A host address outside private, shared (100.64/10), loopback, link-local, 0/8, documentation, multicast and reserved space; one ending in .0 is a network or a four-part version (Jellyfin plugins). */
function isPublicIp(v) {
  const [a, b, c, d] = v.split('.').map(Number)
  if ([a, b, c, d].some((n) => n > 255) || d === 0) return false
  const doc = (a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)
  const shared = a === 100 && b >= 64 && b <= 127
  const priv = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
  return !(a === 0 || a === 127 || a >= 224 || (a === 169 && b === 254) || doc || shared || priv)
}

/** Only these kinds take a per-file rule; the others are allowed by value alone, and terms never. */
const PER_FILE = new Set(['private-ip', 'machine-path', 'email', 'env-value'])
/** These are allowed only as one exact value: ^literal$, where only punctuation may be escaped (\. but never \w). */
const EXACT_ONLY = new Set(['private-key', 'known-token', 'token', 'authorization', 'public-ip'])

const lines = (text) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))

/** Allowlist lines "<kind> <value regex>", or "<kind> <path glob> <value regex>" for PER_FILE kinds; regexes hold no spaces (use \s). */
export function parseAllow(text) {
  return lines(text).map((l) => {
    const parts = l.split(/\s+/)
    if (parts.length < 2 || parts.length > 3) throw new Error(`allowlist: a line needs a kind, an optional path glob and a value regex (kind "${parts[0]}")`)
    if (parts.length === 3 && !PER_FILE.has(parts[0])) throw new Error(`allowlist: no per-file rule for the kind "${parts[0]}"`)
    if (EXACT_ONLY.has(parts[0]) && !/^\^(?:[^\\.*+?[\](){}|^$]|\\[^A-Za-z0-9])+\$$/.test(parts.at(-1))) throw new Error(`allowlist: the kind "${parts[0]}" takes only one exact ^literal$ value`)
    return { kind: parts[0], glob: parts.length === 3 ? parts[1] : null, re: new RegExp(parts.at(-1), 'i') }
  })
}

/** A change from a lower-case to an upper-case letter in the text as written: an edge between words (myPat, PatPhone). */
const CAMEL = '(?<=[a-z])(?=[A-Z])'
const edge = (c, letter, digit) => (/[a-z]/.test(c) ? letter : /[0-9]/.test(c) ? digit : '')

/**
 * Owner terms ("owner-term N", the Nth term of the file) in the form find() takes, matched without regard to case. In
 * text, an end of the term that is a letter may not join a letter, and one that is a digit may not join a digit, unless
 * the case changes from lower to upper there: a name inside a longer word or an all-caps word is not the name, but Pat1990,
 * desktop-pat01, myPat and PatPhone are. An end that is punctuation, like an address prefix's last dot, joins anything.
 * ASCII letters only: Hebrew joins a prefix to a name.
 */
export const ownerTerms = (text) =>
  lines(text).map((t, n) => {
    const value = t.toLowerCase()
    const start = edge(value[0], `(?:(?<![A-Za-z])|${CAMEL})`, '(?<![0-9])')
    const end = edge(value.at(-1), `(?:(?![A-Za-z])|${CAMEL})`, '(?![0-9])')
    return { kind: `owner-term ${n + 1}`, value, re: new RegExp(`${start}(?i:${RegExp.escape(value)})${end}`) }
  })

/** The secret values of an env file (keys ending PASSWORD, SECRET, TOKEN, KEY or USER; 6 characters or more), named by their key. */
export function envSecrets(text) {
  return lines(text).flatMap((l) => {
    const m = /^(?:export\s+)?([A-Za-z0-9_]*(?:PASSWORD|SECRET|TOKEN|KEY|USER))\s*=\s*(["']?)(.*?)\2(?:\s+#.*)?$/i.exec(l)
    // the throwaway test server's account names are its published defaults, not secrets (security, review 26)
    if (!m || m[3].length < 6 || /^TESTSRV\w*_USER$/i.test(m[1])) return []
    return [{ kind: `local-secret ${m[1]}`, value: m[3].toLowerCase() }]
  })
}

/** Every file under `dir` but in the skipped folders, as paths relative to it. */
function walk(dir, skip) {
  const out = []
  const go = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (skip.has(e.name)) continue
      const p = join(d, e.name)
      if (e.isDirectory()) go(p)
      else out.push(relative(dir, p).replaceAll('\\', '/'))
    }
  }
  go(dir)
  return out
}

/** The git-ignored env files of this work tree, found at run time (examples left out: their values are public). */
function localEnvFiles() {
  const envs = walk(ROOT, new Set(['.git', 'node_modules', 'reference', '.worktrees'])).filter((f) => /(^|\/)(\.env(\.[^/]+)?|[^/]+\.env)$/.test(f) && !/example/i.test(f))
  const ignored = spawnSync('git', ['check-ignore', '--stdin'], { cwd: ROOT, input: envs.join('\n') })
  // 1 only means none is ignored; anything else would leave the local secrets unchecked
  if (ignored.status !== 0 && ignored.status !== 1) throw new Error('git check-ignore failed, so the local env files are unknown')
  return String(ignored.stdout ?? '').split(/\r?\n/).filter(Boolean).map((f) => join(ROOT, f))
}

const decodeEscapes = (s) =>
  s.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))

/** Raw hits in a text, values included: they stay in this file and are only handed to the allowlist. */
function find(text, terms, kinds = KINDS, first = 1) {
  const raw = []
  text.split(/\r?\n/).forEach((line, i) => {
    const n = first + i
    for (const [kind, re] of Object.entries(kinds)) {
      for (const m of line.matchAll(re)) {
        const value = m[1] ?? m[2] ?? m[0]
        if (kind !== 'public-ip' || isPublicIp(value)) raw.push({ line: n, kind, value })
      }
    }
    // %XX and \uXXXX can hide a term or an address
    const decoded = decodeEscapes(line)
    const both = `${line}\n${decoded}`
    const lower = both.toLowerCase()
    // an owner term by its edges in the text as written (ownerTerms), a local secret anywhere: a secret inside a longer string still leaks
    for (const t of terms) if (t.re ? t.re.test(both) : lower.includes(t.value)) raw.push({ line: n, kind: t.kind })
    if (decoded !== line && kinds.email) for (const m of decoded.matchAll(KINDS.email)) if (!line.includes(m[1])) raw.push({ line: n, kind: 'email', value: m[1] })
  })
  return raw
}

/** A file's text: UTF-16 by its byte-order mark, else UTF-8, else (binary) its raw bytes for terms and machine paths only. */
function contentHits(buf, terms) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return find(new TextDecoder('utf-16le').decode(buf), terms)
  if (buf[0] === 0xfe && buf[1] === 0xff) return find(new TextDecoder('utf-16be').decode(buf), terms)
  if (!buf.subarray(0, 8000).includes(0)) return find(buf.toString('utf8'), terms)
  // picture metadata holds text as latin1 or UTF-16LE (at either byte alignment)
  const views = [buf.toString('latin1'), buf.toString('utf16le'), buf.subarray(1).toString('utf16le')].join('\n')
  // here a term's neighbours are chance bytes (a PNG text chunk runs straight into its checksum): a term matches anywhere
  const anywhere = terms.map(({ kind, value }) => ({ kind, value }))
  return find(views, anywhere, { 'machine-path': BINARY_PATH }).map((h) => ({ ...h, line: 'binary' }))
}

/** The hits a path reports: a term always, a kind unless an allow line for it matches the value (and the path, for a per-file rule). */
const judge = (raw, file, allow) =>
  raw
    .filter((h) => !h.value || !allow.some((a) => a.kind === h.kind && (!a.glob || posix.matchesGlob(file, a.glob)) && a.re.test(h.value)))
    .map(({ line, kind }) => ({ file, line, kind }))

/** A path's name (line 0) and content hits; a binary file's are judged first, then counted once per kind. */
function fileHits(file, raw, { terms, allow }) {
  const seen = new Set()
  return [...judge(find(file, terms, KINDS, 0), file, allow), ...judge(raw, file, allow)].filter(
    (h) => h.line !== 'binary' || (!seen.has(h.kind) && seen.add(h.kind)),
  )
}

function git(args, opts = {}) {
  const r = spawnSync('git', args, { maxBuffer: 1 << 30, ...opts })
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${String(r.stderr).trim()}`)
  return r.stdout
}

/**
 * The files of a folder, and the prefix that makes them repo paths: in a git work tree what `git add -A` would publish
 * there, tracked or not but never ignored (the allowlist's globs are repo paths, also when a subfolder is scanned); else
 * (a plain folder, or an ignored copy inside a work tree) everything but .git and node_modules, by its path in the folder.
 */
function folderFiles(dir) {
  const prefix = spawnSync('git', ['-C', dir, 'rev-parse', '--show-prefix'], { encoding: 'utf8' })
  const listed = prefix.status === 0 ? String(git(['-C', dir, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'])).split('\0').filter(Boolean) : []
  return listed.length ? [prefix.stdout.replace(/\r?\n$/, ''), listed] : ['', walk(dir, new Set(['.git', 'node_modules']))]
}

export function scanFolder(dir, opts) {
  const [prefix, files] = folderFiles(dir)
  return files.flatMap((file) => {
    const p = join(dir, file)
    const stat = lstatSync(p, { throwIfNoEntry: false })
    // a tracked file deleted from the work tree, or a submodule, publishes no content from here
    if (!stat || stat.isDirectory()) return []
    // a link is published as its target's path, so that text is what is checked; it is never followed out of the folder
    const buf = stat.isSymbolicLink() ? Buffer.from(readlinkSync(p)) : readFileSync(p)
    return fileHits(prefix + file, contentHits(buf, opts.terms), opts)
  })
}

/** Each revision's own object (message, author and committer lines; a tag's and its commit's), then every path of its tree; a blob is read once. */
export function scanRevs(revs, opts, cwd) {
  const hits = []
  const paths = new Map()
  for (const rev of revs) {
    const objects = String(git(['cat-file', '-t', rev], { cwd })).trim() === 'tag' ? [rev, `${rev}^{commit}`] : [rev]
    for (const o of objects) hits.push(...judge(find(String(git(['cat-file', '-p', o], { cwd })), opts.terms), `${o} (message)`, opts.allow))
    for (const entry of String(git(['ls-tree', '-r', '-z', rev], { cwd })).split('\0').filter(Boolean)) {
      const tab = entry.indexOf('\t')
      const [, type, sha] = entry.slice(0, tab).split(' ')
      if (type === 'blob') paths.set(sha, new Set([...(paths.get(sha) ?? []), entry.slice(tab + 1)]))
    }
  }
  if (paths.size === 0) return hits
  const out = git(['cat-file', '--batch'], { cwd, input: [...paths.keys()].join('\n') + '\n' })
  for (let at = 0; at < out.length; ) {
    const eol = out.indexOf(10, at)
    const [sha, type, size] = String(out.subarray(at, eol)).split(' ')
    if (type !== 'blob' || !paths.has(sha)) throw new Error(`git cat-file: unexpected answer for ${sha}`)
    const raw = contentHits(out.subarray(eol + 1, eol + 1 + Number(size)), opts.terms)
    for (const file of paths.get(sha)) hits.push(...fileHits(file, raw, opts))
    at = eol + 2 + Number(size)
  }
  return hits
}

/**
 * The pre-push hook's stdin ("<local ref> <local sha> <remote ref> <remote sha>" per ref) as what the push would publish:
 * every commit, not only each tip (a secret added and removed again still travels in the middle commit), each annotated
 * tag object (its message and tagger), and the ref names.
 */
function pushed(stdin) {
  const revs = new Set()
  const names = []
  for (const line of stdin.split(/\r?\n/)) {
    const [, local, ref, remote] = line.trim().split(/\s+/)
    // a deleted ref publishes nothing
    if (!local || /^0+$/.test(local)) continue
    names.push(ref)
    if (String(git(['cat-file', '-t', local])).trim() === 'tag') revs.add(local)
    // what origin has already (on any branch, or as this ref's old tip when the clone knows it) is public already
    const known = remote && !/^0+$/.test(remote) && spawnSync('git', ['cat-file', '-e', `${remote}^{commit}`]).status === 0 ? [remote] : []
    for (const c of String(git(['rev-list', local, '--not', '--remotes=origin', ...known])).split('\n').filter(Boolean)) revs.add(c)
  }
  return { revs: [...revs], names }
}

const readOr = (file, fallback) => {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return fallback
  }
}

// run as a command, not when a test imports it (paths compared without regard to case: Windows drive letters)
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const args = process.argv.slice(2)
  if (args.length === 0) {
    console.error('usage: node tools/privacy-scan.mjs <folder> | <rev>... | --pushed')
    process.exit(2)
  }
  const owner = ownerTerms(readOr(TERMS, ''))
  let hits
  try {
    const opts = { terms: [...owner, ...localEnvFiles().flatMap((f) => envSecrets(readOr(f, '')))], allow: parseAllow(readOr(ALLOW, '')) }
    if (args[0] === '--pushed') {
      const { revs, names } = pushed(readFileSync(0, 'utf8'))
      hits = [...judge(find(names.join('\n'), opts.terms), '(pushed ref names)', opts.allow), ...scanRevs(revs, opts)]
    }
    else hits = args.length === 1 && statSync(args[0], { throwIfNoEntry: false })?.isDirectory() ? scanFolder(args[0], opts) : scanRevs(args, opts)
  } catch (e) {
    console.error(`privacy-scan: ${e.message}`)
    process.exit(2)
  }
  // a file whose name holds a hit would show the value in its path: it is listed by number instead
  const named = [...new Set(hits.filter((h) => h.line === 0).map((h) => h.file))]
  for (const h of hits) console.log(`${named.includes(h.file) ? `(file name withheld #${named.indexOf(h.file) + 1})` : h.file}:${h.line}: ${h.kind}`)
  const counts = {}
  for (const h of hits) counts[h.kind] = (counts[h.kind] ?? 0) + 1
  if (hits.length) console.log(`privacy-scan: ${hits.length} hits (${Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', ')})`)
  else if (owner.length) console.log('privacy-scan: clean')
  // without the owner's terms any answer is half a check
  if (!owner.length) console.log(`privacy-scan: ${relative(ROOT, TERMS)} has no terms, so the owner's own details were not checked`)
  process.exitCode = owner.length ? (hits.length ? 1 : 0) : 2
}
