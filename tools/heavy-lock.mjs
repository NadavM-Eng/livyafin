// One-at-a-time lock for heavy jobs on the shared machine (browser tests, builds, crawls, measurements): wraps a command and waits until no other agent holds the lock.
//
// Why: several heavy jobs at once (browser tests, a build and a library scan) can overload the machine. Every heavy job now runs through this lock:
//   node tools/heavy-lock.mjs run "<who>: <what>" -- <command> [args...]
//   node tools/heavy-lock.mjs status
// The lock is a file (dev/local/heavy.lock, git-ignored) holding the holder's name, pid and start time. A holder whose
// process is gone, or that is older than the time limit, is treated as stale and replaced. Waiters queue first come first
// served (tools/heavy-queue.mjs, tickets in dev/local/heavy-queue/): only the head of the queue may take the lock; a waiter
// that started under the old code still takes it whenever it is free. Waiting is quiet: one line when it starts waiting,
// one when it gets the lock. `status` lists the holder, a warning when it has held the lock over 15 minutes, and the queue.
import { spawn } from 'node:child_process'
import { closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { addTicket, readQueue, removeTicket } from './heavy-queue.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const LOCK = join(ROOT, 'dev', 'local', 'heavy.lock')
const QUEUE = join(ROOT, 'dev', 'local', 'heavy-queue')
const LONG_HOLD_MS = 15 * 60_000
const MAX_AGE_MS = 45 * 60_000
const POLL_MS = 5_000

function readLock() {
  try {
    return JSON.parse(readFileSync(LOCK, 'utf8'))
  } catch {
    return null
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

function stale(l) {
  return !l || typeof l.pid !== 'number' || !alive(l.pid) || Date.now() - (l.since ?? 0) > MAX_AGE_MS
}

function tryTake(who) {
  mkdirSync(dirname(LOCK), { recursive: true })
  const held = readLock()
  if (held && !stale(held)) return false
  if (held) {
    try {
      unlinkSync(LOCK)
    } catch {
      // another waiter removed it first
    }
  }
  try {
    const fd = openSync(LOCK, 'wx')
    writeSync(fd, JSON.stringify({ who, pid: process.pid, since: Date.now() }))
    closeSync(fd)
    return true
  } catch {
    return false
  }
}

function release() {
  const held = readLock()
  if (held && held.pid === process.pid) {
    try {
      unlinkSync(LOCK)
    } catch {
      // already gone
    }
  }
}

const [cmd, who, sep, ...rest] = process.argv.slice(2)
const minutes = (since) => Math.round((Date.now() - since) / 60000)
if (cmd === 'status') {
  const l = readLock()
  console.log(!l || stale(l) ? 'free' : `held by "${l.who}" for ${minutes(l.since)} min (pid ${l.pid})`)
  if (l && !stale(l) && Date.now() - l.since > LONG_HOLD_MS) console.log(`warning: held for over ${LONG_HOLD_MS / 60000} min; check that pid ${l.pid} is still working`)
  readQueue(QUEUE, alive).forEach((t, i) => console.log(`${i + 1}. "${t.who}" waiting ${minutes(t.since)} min (pid ${t.pid})`))
  process.exit(0)
}
if (cmd !== 'run' || !who || sep !== '--' || rest.length === 0) {
  console.error('usage: node tools/heavy-lock.mjs run "<who>: <what>" -- <command> [args...] | status')
  process.exit(2)
}
const ticket = addTicket(QUEUE, who)
process.on('exit', () => removeTicket(QUEUE, ticket))
const leave = () => process.exit(130)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, leave)
const atHead = () => readQueue(QUEUE, alive)[0]?.pid === process.pid
let announced = false
while (!(atHead() && tryTake(who))) {
  if (!announced) {
    const l = readLock()
    const ahead = readQueue(QUEUE, alive).findIndex((t) => t.pid === process.pid)
    console.log(`[heavy-lock] waiting: "${l?.who ?? 'someone'}" is running a heavy job; ${ahead} ahead in the queue`)
    announced = true
  }
  await new Promise((r) => setTimeout(r, POLL_MS))
}
removeTicket(QUEUE, ticket)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.off(sig, leave)
console.log(`[heavy-lock] got the lock for "${who}"`)
// npm and npx are .cmd files on Windows, so the command goes through a shell as one quoted line
const quote = (a) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : `"${a.replace(/"/g, '\\"')}"`)
const child = spawn(rest.map(quote).join(' '), { stdio: 'inherit', shell: true })
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => child.kill(sig))
child.on('exit', (code) => {
  release()
  process.exit(code ?? 1)
})
child.on('error', (e) => {
  console.error(`[heavy-lock] could not start: ${e.message}`)
  release()
  process.exit(1)
})
