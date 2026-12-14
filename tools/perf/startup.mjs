// Start-up waterfall: a cold (or warm) load of one page in headless Edge, with optional network throttling, listing every request with its start, end, size and initiator, plus first paint, the page's first card and settle times.
//   node tools/perf/startup.mjs [page=/] [profile=none|lan|broadband|mobile] [runs=3] [warm]
// Output: shots/out/perf/startup-<profile>-<label>.json and a text waterfall on stdout (first run).
import { APP, OBSERVE, launchEdge, signIn, signedInContext, save, stats, sleep, trafficRecorder } from './lib.mjs'

const PAGE = process.argv[2] ?? '/'
const PROFILE = process.argv[3] ?? 'none'
const RUNS = Number(process.argv[4] ?? 3)
const WARM = process.argv[5] === 'warm'
const LABEL = process.env.LABEL ?? 'now'
const BASE = process.env.PERF_APP_URL ?? APP
// latency in ms (added per request by Chromium), throughput in bytes/s
const PROFILES = {
  none: null,
  lan: { latency: 2, downloadThroughput: 100e6 / 8, uploadThroughput: 100e6 / 8 },
  broadband: { latency: 25, downloadThroughput: 50e6 / 8, uploadThroughput: 10e6 / 8 },
  mobile: { latency: 80, downloadThroughput: 10e6 / 8, uploadThroughput: 3e6 / 8 },
}
const net = PROFILES[PROFILE]

const sess = await signIn('user', 'startup')
const browser = await launchEdge()
const runs = []
try {
  for (let i = 0; i < RUNS + (WARM ? 0 : 0); i++) {
    const ctx = await signedInContext(browser, sess, BASE)
    let page = await ctx.newPage()
    if (WARM) {
      // fill the cache once, then measure a fresh tab in the same profile
      await page.goto(BASE + PAGE, { waitUntil: 'networkidle' }).catch(() => {})
      // leave it the way a person does (pagehide fires; Playwright's close() skips the page's unload events)
      await page.goto('about:blank')
      await page.close()
      page = await ctx.newPage()
    }
    await page.addInitScript(OBSERVE, { card: true })
    const rec = await trafficRecorder(page)
    if (net) await rec.cdp.send('Network.emulateNetworkConditions', { offline: false, ...net })
    let t0 = 0
    rec.cdp.on('Network.requestWillBeSent', (e) => (t0 ||= e.timestamp))
    const ms = (t) => (t === undefined ? undefined : (t - t0) * 1000)
    const wall0 = Date.now()
    await page.goto(BASE + PAGE, { waitUntil: 'commit' })
    // settled: no new request finished for 1.5 s (after the first card), or 30 s
    let last = Date.now()
    let n = 0
    while (Date.now() - wall0 < 30000) {
      const done = rec.finished().filter((r) => !r.failed).length
      if (done !== n) {
        n = done
        last = Date.now()
      }
      else if (Date.now() - last > 1500) break
      await sleep(100)
    }
    const perf = await page.evaluate(() => window.__perf)
    const list = rec
      .all()
      .filter((r) => !r.url.startsWith('data:') && !r.url.startsWith('blob:'))
      .map((r) => ({ url: r.url, method: r.method, type: r.type, start: ms(r.t0), init: r.init, prio: r.prio, status: r.status, cache: r.fromCache || r.fromMemory, ttfb: ms(r.ttfbT), proto: r.proto, end: r.failed ? undefined : ms(r.t1), bytes: r.bytes }))
      .sort((a, b) => a.start - b.start)
    const settled = Math.max(...list.map((r) => r.end ?? 0))
    runs.push({ perf, settled, list, bytes: list.reduce((a, r) => a + (r.bytes ?? 0), 0), count: list.length })
    if (i === 0) {
      console.log(`${PAGE} profile=${PROFILE} ${WARM ? 'warm' : 'cold'}: fcp ${perf.fcp.toFixed(0)} card ${perf.card.toFixed(0)} lcp ${perf.lcp.toFixed(0)} settled ${settled.toFixed(0)} ms, ${list.length} requests`)
      for (const r of list) {
        const u = new URL(r.url)
        const name = (u.port === '8097' ? 'JF ' : '') + u.pathname.replace(/[0-9a-f]{32}/g, ':id').slice(0, 58) + (u.port === '8097' && u.search ? '?…' : '')
        console.log(`${r.start.toFixed(0).padStart(6)} → ${(r.end ?? -1).toFixed(0).padStart(6)}  ${String(Math.round((r.bytes ?? 0) / 1024)).padStart(5)}K ${r.cache ? 'cache' : '     '} ${(r.type ?? '').padEnd(10)} ${name}`)
      }
    }
    await ctx.close()
  }
} finally {
  await browser.close()
}
const s = (k) => stats(runs.map((r) => r[k] ?? r.perf[k]))
const summary = { page: PAGE, profile: PROFILE, warm: WARM, label: LABEL, fcp: s('fcp'), card: s('card'), lcp: s('lcp'), settled: s('settled'), bytes: s('bytes'), count: s('count') }
console.log(JSON.stringify({ fcp: summary.fcp.median, card: summary.card.median, lcp: summary.lcp.median, settled: Math.round(summary.settled.median), kb: Math.round(summary.bytes.median / 1024), req: summary.count.median }))
save(`startup-${PROFILE}-${WARM ? 'warm' : 'cold'}-${LABEL}${PAGE === '/' ? '' : PAGE.replace(/\W+/g, '_')}.json`, { summary, runs })
