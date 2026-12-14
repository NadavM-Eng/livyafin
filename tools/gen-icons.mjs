#!/usr/bin/env node
// Renders the app's icons (browser tab, home screen, web app manifest) from the Livyafin icon, tools/livyafin-icon.svg.
//
//   node tools/gen-icons.mjs           -> public/favicon.ico, public/icons/*.png
//
// The SVG is the owner's pick C1 (d21, 2026-12-13): a 512 square tile, the whale on a blue gradient, square corners and
// the whale at full size. Each icon sets the tile's corner radius (its `rx`) and the whale's zoom (its `scale`); the small
// browser-tab icons zoom in a little so the whale still reads at 16px. Headless, muted Chromium draws them
// (tools/quiet-playwright.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SVG = fs.readFileSync(path.join(ROOT, 'tools', 'livyafin-icon.svg'), 'utf8')
const OUT = path.join(ROOT, 'public')
// a redrawn SVG without these would otherwise render every size the same
if (!SVG.includes('rx="0"') || !SVG.includes('scale(1)')) throw new Error('livyafin-icon.svg: expected rx="0" and scale(1) to set per size')

/** name, size in px, corner radius as a share of the size, zoom of the whale */
const ICONS = [
  // the web app manifest: "any" with rounded corners, "maskable" full bleed (the launcher cuts the shape)
  { file: 'icons/icon-192.png', size: 192, radius: 0.22, zoom: 1 },
  { file: 'icons/icon-512.png', size: 512, radius: 0.22, zoom: 1 },
  { file: 'icons/icon-maskable-512.png', size: 512, radius: 0, zoom: 1 },
  // iOS home screen: full bleed, iOS rounds the corners itself
  { file: 'icons/apple-touch-icon.png', size: 180, radius: 0, zoom: 1 },
  // the browser tab: the whale nearer the edges
  { file: 'icons/favicon-16.png', size: 16, radius: 0.2, zoom: 1.18 },
  { file: 'icons/favicon-32.png', size: 32, radius: 0.2, zoom: 1.18 },
  { file: 'icons/favicon-48.png', size: 48, radius: 0.2, zoom: 1.18 },
]

/** A .ico holding PNG images (every current browser reads PNG entries). */
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length)
  head.writeUInt16LE(0, 0)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(pngs.length, 4)
  let offset = head.length
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i
    head.writeUInt8(size >= 256 ? 0 : size, e)
    head.writeUInt8(size >= 256 ? 0 : size, e + 1)
    head.writeUInt8(0, e + 2)
    head.writeUInt8(0, e + 3)
    head.writeUInt16LE(1, e + 4)
    head.writeUInt16LE(32, e + 6)
    head.writeUInt32LE(data.length, e + 8)
    head.writeUInt32LE(offset, e + 12)
    offset += data.length
  })
  return Buffer.concat([head, ...pngs.map((p) => p.data)])
}

const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] })
const page = await browser.newPage({ deviceScaleFactor: 1 })
const rendered = new Map()
for (const icon of ICONS) {
  await page.setViewportSize({ width: icon.size, height: icon.size })
  const svg = SVG.replace('rx="0"', `rx="${icon.radius * 512}"`).replace('scale(1)', `scale(${icon.zoom})`)
  await page.setContent(
    `<body style="margin:0;background:transparent"><img width="${icon.size}" height="${icon.size}" style="display:block" ` +
      `src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body>`,
  )
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
  const data = await page.screenshot({ omitBackground: true })
  fs.mkdirSync(path.dirname(path.join(OUT, icon.file)), { recursive: true })
  fs.writeFileSync(path.join(OUT, icon.file), data)
  rendered.set(icon.file, { size: icon.size, data })
  console.log(`[icons] ${icon.file} ${icon.size}px`)
}
await browser.close()

const favicons = ['icons/favicon-16.png', 'icons/favicon-32.png', 'icons/favicon-48.png'].map((f) => rendered.get(f))
fs.writeFileSync(path.join(OUT, 'favicon.ico'), ico(favicons))
console.log('[icons] favicon.ico (16, 32, 48)')
