// The heavy lock's waiting order: first come first served, and a ticket whose waiter is gone does not block the queue.
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { addTicket, orderTickets, readQueue } from './heavy-queue.mjs'

let dir = ''
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

describe('heavy-lock queue', () => {
  it('orders waiters by arrival, the pid breaking a tie', () => {
    const { live } = orderTickets(
      [
        { pid: 30, who: 'c', since: 300 },
        { pid: 20, who: 'b', since: 100 },
        { pid: 10, who: 'a', since: 100 },
      ],
      () => true,
    )
    expect(live.map((t) => t.who)).toEqual(['a', 'b', 'c'])
  })

  it("drops a dead waiter's ticket, file included, so the next one is at the head", () => {
    dir = mkdtempSync(join(tmpdir(), 'heavy-queue-'))
    addTicket(dir, 'killed', 111, 1)
    addTicket(dir, 'next', 222, 2)
    const queue = readQueue(dir, (pid) => pid !== 111)
    expect(queue.map((t) => t.who)).toEqual(['next'])
    expect(readdirSync(dir)).toEqual(['2-222.json'])
    expect(existsSync(join(dir, '1-111.json'))).toBe(false)
  })
})
