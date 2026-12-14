import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// The oldest supported engines (Chrome/Edge 119, Firefox 128) know neither :dir() nor text-box. A selector list
// with :dir() in it is dropped whole by Chrome 119, and Firefox 128 skips text-box, so the app's stylesheets use the
// document's dir attribute and the exact trimming helpers of src/theme/global.css (t-line, t-trim) instead.
// vitest runs from the repository root (the jsdom environment gives import.meta.url an http scheme)
const SRC = join(process.cwd(), 'src')

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return cssFiles(p)
    return e.name.endsWith('.css') ? [p] : []
  })
}

const sheets = cssFiles(SRC).map((file) => ({
  file: relative(SRC, file).replaceAll('\\', '/'),
  css: readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
}))

describe('stylesheets for the oldest supported engines', () => {
  it('finds the stylesheets', () => {
    expect(sheets.length).toBeGreaterThan(50)
  })

  it('use no :dir() selector', () => {
    expect(sheets.filter((s) => /:dir\(/.test(s.css)).map((s) => s.file)).toEqual([])
  })

  it('trim text with text-box only in the kit helper (t-trimBox) and its resets', () => {
    const uses = sheets.flatMap((s) =>
      [...s.css.matchAll(/text-box(?:-trim|-edge)?\s*:\s*([^;}]+)/g)].filter((m) => m[1].trim() !== 'normal').map(() => s.file),
    )
    expect(uses).toEqual(['theme/global.css'])
  })
})

// The shared web look (src/ui/webLook) draws buttons and checkboxes outside the calendar too: a --cal-* variable is set
// only under the calendar's root, and outside it the pressed fill went missing (dark text on a dark page).
describe('the shared web look', () => {
  // the web kit (ui/web) took over most of the web look's parts; both must stay free of calendar-only variables
  const webLook = sheets.filter((s) => s.file.startsWith('ui/webLook/') || s.file.startsWith('ui/web/'))

  it('uses no calendar-only variable', () => {
    expect(webLook.length).toBeGreaterThan(1)
    expect(webLook.filter((s) => /var\(--cal-/.test(s.css)).map((s) => s.file)).toEqual([])
  })

  it('presses with a fill every theme defines', () => {
    expect(webLook.find((s) => s.file === 'ui/webLook/webLook.module.css')?.css).toMatch(/:active[^{]*\{[^}]*background: var\(--c-inverse-surface-pressed\)/)
    const tokens = sheets.find((s) => s.file === 'theme/tokens.css')?.css ?? ''
    const themes = tokens.match(/--c-inverse-surface:/g)?.length ?? 0
    expect(themes).toBeGreaterThan(1)
    expect(tokens.match(/--c-inverse-surface-pressed:/g)?.length).toBe(themes)
  })
})
