// Pictures on a cold page: every picture request (bytes, size asked for) and every card picture on screen (its pixels against the device pixels it is shown at), at a chosen window size and pixel density, plus a screenshot.
//   node tools/perf/pictures.mjs <label> [width=1440] [height=900] [dpr=1] [page=/] [mobile]
// Output: shots/out/perf/pictures-<label>.json and pictures/<label>.png. One headless muted Edge; the session is signed out at the end.
import path from 'node:path'
import { APP, OBSERVE, OUT, jf, launchEdge, save, signIn, signedInContext, stats, trafficRecorder } from './lib.mjs'

const [label = 'now', w = '1440', h = '900', dpr = '1', PAGE = '/', mobile] = process.argv.slice(2)
const isMobile = mobile === 'mobile'
const sess = await signIn('user', 'pictures')
const browser = await launchEdge()
let out
try {
  const ctx = await signedInContext(browser, sess, APP, { viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: Number(dpr), isMobile, hasTouch: isMobile })
  const page = await ctx.newPage()
  await page.addInitScript(OBSERVE, { card: true })
  const rec = await trafficRecorder(page)
  await page.goto(APP + PAGE, { waitUntil: 'commit' })
  await rec.quiet(1500, 30000)
  // every picture on screen loaded and faded in
  await page.waitForFunction(() => [...document.querySelectorAll('[data-card-surface] img')].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(1200)
  const perf = await page.evaluate(() => window.__perf)
  const shown = await page.evaluate(() =>
    [...document.querySelectorAll('[data-card-surface] img')]
      .map((img) => {
        const r = img.getBoundingClientRect()
        return { src: img.currentSrc, nw: img.naturalWidth, nh: img.naturalHeight, cw: r.width, ch: r.height, fit: getComputedStyle(img).objectFit, onScreen: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth }
      })
      .filter((i) => i.nw > 0 && i.cw > 0),
  )
  // linear over-size: how many times the needed pixels the picture has (cover: the tighter side decides; contain: the looser side)
  for (const i of shown) {
    const rw = i.nw / (i.cw * Number(dpr))
    const rh = i.nh / (i.ch * Number(dpr))
    i.over = i.fit === 'contain' ? Math.max(rw, rh) : Math.min(rw, rh)
  }
  await page.screenshot({ path: path.join(OUT, 'pictures', `${label}.png`) })
  const all = rec.finished().filter((r) => !r.url.startsWith('data:') && !r.url.startsWith('blob:'))
  const pics = all.filter((r) => /\/Images\//.test(r.url) && !r.failed)
  const sum = (xs) => xs.reduce((a, r) => a + (r.bytes ?? 0), 0)
  out = {
    label,
    viewport: { w: Number(w), h: Number(h), dpr: Number(dpr), isMobile },
    page: PAGE,
    firstCardMs: Math.round(perf.card),
    fcpMs: Math.round(perf.fcp),
    lcpMs: Math.round(perf.lcp),
    requests: all.length,
    kb: Math.round(sum(all) / 1024),
    pictureRequests: pics.length,
    pictureKB: Math.round(sum(pics) / 1024),
    over: stats(shown.map((i) => i.over)),
    overOnScreen: stats(shown.filter((i) => i.onScreen).map((i) => i.over)),
    shown,
    pictures: pics.map((r) => ({ url: r.url.replace(/^https?:\/\/[^/]+/, ''), bytes: r.bytes, mime: r.mime })),
  }
  await ctx.close()
} finally {
  await browser.close()
  await jf(sess, '/Sessions/Logout', { method: 'POST' }).catch(() => {})
}
save(`pictures-${label}.json`, out)
const { shown, pictures, ...summary } = out
console.log(JSON.stringify({ ...summary, over: out.over.median?.toFixed(2), overOnScreen: out.overOnScreen.median?.toFixed(2) }))
