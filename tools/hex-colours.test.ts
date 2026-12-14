// The colour rule as a test: no hex colour in a component's .module.css or .tsx under src (src/theme excepted), but for the few deliberate fixed colours listed here, each with its reason.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src')

/** Today's deliberate fixed colours: a file under src, its hex values (lower case), and why they don't follow the theme. */
const FIXED: Record<string, { hex: string[]; why: string }> = {
  'features/setup/QuickConnectQr.tsx': { hex: ['#fff', '#000'], why: 'a QR code stays black on white in every theme, so phone cameras read it' },
  'ui/icons/DrawableIcon.tsx': { hex: ['#f93208', '#02902e', '#0fc755'], why: 'the rating sources’ own icon colours, copied from the TV app’s vector drawables' },
  'features/common/requests/requests.module.css': {
    hex: ['#7fd3e8', '#958da5', '#5a5266'],
    why: 'the request screens’ own tokens on the Calendar’s fixed look (design boards R-Controls and C3)',
  },
  'ui/webLook/webLook.module.css': {
    hex: ['#2e2938', '#93dba4', '#ffe08a', '#b9a0ff', '#f2b661', '#74b9ff', '#58d3bc'],
    why: 'the Calendar look’s own tokens, the same in every theme (docs/spec/design/calendar.md)',
  },
}

// not a link target (href="#add")
const HEX = /(?<![\w&#/]|href=["'`])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi
/** A hex in a comment names a colour; it paints nothing. (A `//` counts as a comment only at a line's start or after a space, so URLs stay.) */
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')

function componentFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return p === join(SRC, 'theme') ? [] : componentFiles(p)
    return /\.module\.css$|(?<!\.test)\.tsx$/.test(e.name) ? [p] : []
  })
}

/** Every hex colour a component paints, by file under src. */
function hexColours(): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const file of componentFiles(SRC)) {
    const hex = [...withoutComments(readFileSync(file, 'utf8')).matchAll(HEX)].map((m) => m[0].toLowerCase())
    if (hex.length) out[relative(SRC, file).replaceAll('\\', '/')] = [...new Set(hex)]
  }
  return out
}

it('paints no hex colour outside src/theme but for the listed fixed ones', () => {
  const found = hexColours()
  // a theme colour comes from a token: var(--c-…), or a fixed var(--fx-…) (src/theme/tokens.css)
  expect(Object.entries(found).flatMap(([f, hex]) => hex.filter((h) => !FIXED[f]?.hex.includes(h)).map((h) => `${f}: ${h}`))).toEqual([])
  // a fixed colour that is gone leaves the list
  expect(Object.entries(FIXED).flatMap(([f, { hex }]) => hex.filter((h) => !found[f]?.includes(h)).map((h) => `${f}: ${h}`))).toEqual([])
})
