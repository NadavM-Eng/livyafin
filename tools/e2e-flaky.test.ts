// e2e/flaky.json stays valid: each entry names an existing spec and a test in it, an owner, a reason and the date it was added.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const list = JSON.parse(readFileSync(`${root}e2e/flaky.json`, 'utf8')) as Record<string, string>[]

it('e2e/flaky.json: every entry names an existing spec and one of its tests, an owner, a reason and a date', () => {
  expect(Array.isArray(list)).toBe(true)
  for (const entry of list) {
    const { spec, title, owner, reason, added } = entry
    expect(Object.keys(entry).sort(), spec).toEqual(['added', 'owner', 'reason', 'spec', 'title'])
    expect(existsSync(`${root}${spec}`), `${spec} exists`).toBe(true)
    // a renamed test leaves its entry behind: each part of the title path is still written in the spec
    const source = readFileSync(`${root}${spec}`, 'utf8').replaceAll("\\'", "'")
    if (title !== '*') for (const part of title.split(' › ')) expect(source, `${spec}: "${part}"`).toContain(part)
    expect(owner, spec).toMatch(/^[a-z-]+$/)
    expect(reason.length, spec).toBeGreaterThan(20)
    expect(added, spec).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  }
  expect(new Set(list.map((e) => `${e.spec} ${e.title}`)).size, 'no entry twice').toBe(list.length)
})
