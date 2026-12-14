import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

describe('the code map (npm run map)', () => {
  // The map itself is written on demand and not stored in git; its hand-kept lists in tools/code-map/ are. When this
  // fails, correct the entry that names a file that is gone.
  it('names only files that exist in its hand-kept lists', () => {
    let output = ''
    let ok = true
    try {
      output = execFileSync(process.execPath, ['tools/gen-code-map.mjs', '--check'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      ok = false
      const err = e as { stdout?: string; stderr?: string }
      output = `${err.stdout ?? ''}${err.stderr ?? ''}`
    }
    expect(ok, output).toBe(true)
  })
})
