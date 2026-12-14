// The waiting order of tools/heavy-lock.mjs: one ticket file per waiter (pid, name, time), first come first served; a
// ticket whose waiter is gone is dropped, so a killed waiter never blocks the queue.
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Live tickets in order (earliest first, pid breaks a tie) and the dead ones, from `alive(pid)`. */
export function orderTickets(tickets, alive) {
  const live = []
  const dead = []
  for (const t of tickets) (typeof t.pid === 'number' && alive(t.pid) ? live : dead).push(t)
  live.sort((a, b) => a.since - b.since || a.pid - b.pid)
  return { live, dead }
}

const fileOf = (t) => `${t.since}-${t.pid}.json`

/** Writes this process's ticket and returns it. */
export function addTicket(dir, who, pid = process.pid, since = Date.now()) {
  mkdirSync(dir, { recursive: true })
  const t = { pid, who, since }
  writeFileSync(join(dir, fileOf(t)), JSON.stringify(t))
  return t
}

export function removeTicket(dir, t) {
  try {
    unlinkSync(join(dir, fileOf(t)))
  } catch {
    // already gone
  }
}

/** The live queue in order; dead tickets are deleted on the way. */
export function readQueue(dir, alive) {
  let names = []
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.json'))
  } catch {
    return []
  }
  const tickets = []
  for (const n of names) {
    try {
      tickets.push(JSON.parse(readFileSync(join(dir, n), 'utf8')))
    } catch {
      // half-written or just removed
    }
  }
  const { live, dead } = orderTickets(tickets, alive)
  for (const t of dead) removeTicket(dir, t)
  return live
}
