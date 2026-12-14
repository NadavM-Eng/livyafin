# Performance engineer: archive of finished work

Moved here from AGENT-NOTES.md on 2026-12-11 (text unchanged). Scripts named here that were deleted on 2026-12-11 (report.mjs, edge-baseline.mjs, heapclosure.mjs, slowrows.mjs) are in git history.

## Open leads (2026-12-04)

- FOUND 2026-12-04, FIX APPLIED to the working tree on the lead's request (not committed; lead reviews/commits):
  `lastContentFocus` (src/app/shell/shellFocus.ts) and `leftToNothing` (src/features/common/hoverIntent.ts) are now WeakRefs.
  Both were needed (hover-only patch still left 380 nodes). Unit tests: one per module, using Node's gc switched on at run time
  (`v8.setFlagsFromString('--expose-gc')` + `vm.runInNewContext('gc')`, imported dynamically because src has no Node types); both
  fail without the fix. The shellFocus one sits first in its file: frame loops left by later cases stop V8 from clearing WeakRef
  targets in time (kept in `weak_refs_keep_during_job`).
  Before/after on two real builds of 18980a3 (`tools/perf/build-variant.ps1`, releases `18980a3-before` / `18980a3-after` in the
  perf native home): leakhunt nodes left after one visit 380/215/429/547/918 -> 33/9/37/60/20 (movie/series/library/search/settings),
  listeners 48/23/85/170/196 -> 0/0/0/7/0. Same 3-min browse + 2-min idle (16 pages): nodes 1980 -> 1493, listeners 998 -> 835,
  JS heap 13.0 -> 13.2 MB (unchanged: heap growth is compiled code + cached data, not the leftover pages).
- First fix committed by the lead as 50d8f80. Follow-up (applied, not committed, 2026-12-04):
  - `lastFocused` in src/features/home/HomePage.tsx (refocus-a-dropped-card memory) -> WeakRef. Browser test
    `home.spec.ts` "…also when browsing with the mouse" (desktop): 42 old Home cards alive without the fix, 0 with it.
  - Fourth holder: `origin` in src/ui/lib/inputModality.ts (element of the last key/pointer press; Enter on a card or the Back
    key sets it to an element of the page being left) -> WeakRef. Browser test `home.spec.ts` "Home lets go of the cards of
    the Home it replaced…" (keyboard): 42 -> 0. Unit test in inputModality.test.ts fails without the fix.
  - Same browse run (LEAK_CHECK=120, 3 min, 16 pages) on builds of 50d8f80: as committed 1493 nodes / 835 listeners / 13.2 MB;
    + origin 1493 / 835 / 13.2; + origin + Home 1038 / 675 / 13.1. leakhunt per page unchanged (pushState scenario has no press).
  - Counting leftovers in a browser test: CDP `Runtime.queryObjects(HTMLElement.prototype)` (collects garbage first) and filter
    `!isConnected && hasAttribute('data-home-pos')` in try/catch (the list includes prototypes). Playwright's role checks put a
    `__playwright_snapshot_cache_` on elements that links old elements together; it is not a root, the app's reference is.
  - series.spec.ts:190 tab-switch step now dispatches blur/focusout -> window blur -> window focus -> focus/focusin on the same
    card (Playwright's Chromium never re-focuses a page brought to front). Passes 3/3 in bundled Chromium and in Edge; with
    `isFocusReturn` forced false it fails at that step (selection jumps back), so it still proves the episode-hover fix.
- File-name trap: browse.mjs LEAK_CHECK writes `browse-wholphin-leak.json` / `raw/browse-wholphin-leak.csv`; later leak runs overwrote
  the first leak check, so the report can no longer be regenerated as published. The published artifact (version 3) is the source
  of truth; the local regenerated copy is `report-regenerated-STALE.html`. Next time give each run its own label.
- Remaining per-visit heap creep is V8 compiled code (heap snapshot "code" +1.5 MB over 30 visits), decaying: +0.9 MB over the
  first 5 visits, ~20 KB/visit by visit 30. Not a leak. CDP Network recording adds its own retained request data: leak tests use NO_NET=1.
- Tools: `build-variant.ps1` (commit + patch -> test release in the perf home), `leakhunt.mjs` (same page kind N times, GC, nodes/listeners/heap per round; SNAPSHOT=1, NO_NET=1), `heapdiff.mjs`
  (snapshot diff, detached nodes, retainer paths), `heapclosure.mjs` (event-listener closures whose scope holds a detached node).
  Minified names: map a scope variable back to source by grepping the chunk for its assignments (e.g. `Ko=` in index-*.js).

- Dynamic-colour backdrop fetches the original-size backdrop for colour extraction (`backdropColorSourceFor`,
  src/app/shell/backdropService.ts) on top of the window-sized one: 100-260 KB each on the test server, likely MBs on real libraries.
- `fa_solid_900.ttf` (420 KB raw / 171 KB gzip) is loaded on every cold visit; a WOFF2 subset would save ~150 KB.
- Server compresses each static response on every request (server/app.ts `compress()`); precompressed gzip/brotli would remove it.
- CORS preflights: Jellyfin answers OPTIONS without Access-Control-Max-Age.
- Not yet measured: phones/throttled network, HEVC/HDR hardware decode (needs a visible window), Seerr pages, a real-size library,
  hour-long sessions.

## Start-up speed (2026-12-08, overnight task)

- **Harness:** `tools/perf/wanproxy.mjs [rttMs] [mbit]` = local HTTPS + HTTP/2 reverse proxies (app on https://localhost:8443,
  Jellyfin on https://localhost:8444) that add a real round trip to every request, CORS preflights included (Chrome's own
  throttling skips preflights and my side server speaks HTTP/1.1, both unrealistic). Side server config `perf-wan.env`
  (JELLYFIN_URL=https://localhost:8444); browsers need PERF_WAN=1 (adds --ignore-certificate-errors), PERF_APP_URL and
  PERF_JF_PUBLIC_URL. `tools/perf/startup.mjs [page] [profile] [runs] [warm]` = waterfall + FCP / first card picture / LCP / settled.
  Warm runs leave the first tab via about:blank (Playwright's close() skips pagehide). Scripts: `shots/out/perf/startup-ab.sh`,
  `final-ab.sh`, `side-direct.sh` (server.js without the supervisor; the supervisor passes only SERVER_KEYS).
- **Git Bash traps:** `MSYS_NO_PATHCONV=1` is needed for a `/` argument but then env paths are not converted: pass Windows paths
  (`pwd -W`). build-variant.ps1 started from bash sometimes fails silently; from PowerShell it works (retry after removing
  `work/<name>-*`).
- **Findings (live release fce9026 / HEAD 83a92e4, Home, cold, 60 ms round trip):** six Jellyfin steps one after another before
  Home's rows (config.json -> Info -> Me -> Info again -> UserViews/... -> DisplayPreferences -> /wholphin/public -> rows), each a
  preflight + call; Home rows 4 at a time; config.json and both fonts discovered late. The live server answers in 2-10 ms: the
  time is network round trips. Live config puts Jellyfin on another origin, so every API call is preflighted.
- **On main (uncommitted, for the lead):** session start in parallel (api/session.ts), Home settings reads in parallel and beside
  the library list (home/model/homeSettings.ts, home/data/useHomeData.ts), rows 12 at a time, preloads of config.json + icon font
  (index.html) + text font (vite.config.ts preloadTextFont), session check before a non-English UI language loads (app/startup.ts).
- **Branch perf/exotic** (worktree `.worktrees/perf-exotic`, own npm ci; junction `node_modules/rvfc-polyfill` -> the worktree's
  own vendor/: unlink before removing the worktree): A same-origin Jellyfin API proxy (JELLYFIN_API_PROXY), B Home's first data
  sent with the session check, C build-time Brotli/gzip, E session snapshot for repeat visits.
- **Results (final-ab.sh, median of 5, first poster on Home in ms; cold 60 ms / repeat 60 ms / cold 20 ms / 60 ms + 10 Mbit;
  KB per cold Home):** before 1777 / 1740 / 845 / 1998, 1410 KB; main (safe) 1010 / 1025 / 640 / 1174, 1411 KB;
  +A proxy 809 / 840 / 499 / 862; +B 748 / 697 / 447 / 871; +C Brotli 700 / (935 noisy) / 425 / 790, 1333 KB;
  +E snapshot 727 / 504 / 426 / 786, 1333 KB. Raw: shots/out/perf/final-ab.log, startup-*-final-*.json.
- Branch e2e (after rebasing onto main 34c3da4): desktop+keyboard sign-in, accounts, home, navigation, drawer, home-settings, browse,
  detail, settings 92/92; phone sign-in/home/accounts 15/15. A snapshot of the "View more" grid broke its scroll restore after a
  reload (home.spec:224): the snapshot keeps only home/settings and home/row.
- My index.html preloads and vite.config.ts preloadTextFont were committed inside other agents' commits (5c06e16, f3a3edd).
- Open: icon font subset (needs fonttools, asked the lead), backdrop colour source at original size (product decision), service
  worker / cached config for repeat visits (~1 more round trip), Jellyfin's DisplayPreferences is the slowest call (~200 ms server).
- **Owner's slow load (helper, 2026-12-08):** assets 0.58 s over HTTP/3, then `GET /Users/Me` 56.7 s (Jellyfin SQLite "database
  busy", disk over 100 % busy with a queue of 6.5 while agents ran); Home rows afterwards 2.4-6.7 s on the server. On 8097 the
  same reads take 9-70 ms. Main now: Users/Me timeout 20 s (CURRENT_USER_TIMEOUT_MS) keeping the sign-in (`startupStalled`),
  loading screen "Waiting for the server…" + Retry after 5 s and "not answering" + Retry + "Choose another user" after the
  timeout (src/app/LoadingScreen.tsx); Home already paints its frame and per-row "Loading…" at once: with a real server
  times (wanproxy PERF_SLOW) the recently-added rows filled at 3.5 s instead of 4.3-7.1 s thanks to 12-at-a-time.
  Tools: `tools/perf/slowrows.mjs`; wanproxy `PERF_SLOW` (start it with MSYS_NO_PATHCONV=1, else Git Bash turns the paths
  into Windows paths).
- **Icon font subset:** `tools/gen-icon-font.mjs` (Python + fonttools + brotli; PYTHON=<python.exe> on this machine, the
  `python` on PATH is a Store alias Node cannot start; fonttools lives in my scratch folder's pylib) writes
  src/theme/fonts/wholphin-icons.woff2 (5,180 bytes; full font 419,720 bytes / 171 KB gzip). `tools/gen-icon-font.test.ts`
  reads the WOFF2 cmap itself and fails when faCodepoints.ts has an icon the font lacks (checked with a fake 0xf1fc).
  Cold first visit 1417 -> 1254 KB; icons pixel-identical (drawer, movie page).
- **Branch perf/safe (2026-12-08, owner "1 to 3 now, 4 later"):** worktree `.worktrees/perf-safe` (own npm ci; junction
  node_modules/rvfc-polyfill -> its own vendor/, unlink before removal; its .env.local copy points every Jellyfin key at 8097).
  From main fe17299: B (9cb3d67), C (d843e08, the API-proxy server test removed), E (20afed9, 1d25528), a470c6b (test: a
  snapshot session survives a silent server; code map). A held (needs the auth study: changes who Jellyfin sees as local).
  Conflict resolved by hand: main's start-up timeout vs E: with a live snapshot session a timeout no longer sets startupStalled.
- **Without A, measured interleaved (safe-iso.sh, 10 runs per build, median first poster):** main 646 / 1181 ms (20 / 60 ms
  round trip), branch 546 / 994, branch without B 607 / 1124, branch without C 556 / 974; at 60 ms + 10 Mbit main 1158,
  branch 1062, branch without C 1105. Repeat visit (E) 948 -> 489. KB per cold Home 1255 -> 1210. A first non-interleaved
  run (safe-ab.sh) showed the branch slower at 20 ms and a late first paint: machine noise, gone when interleaved. Lesson:
  interleave builds in rounds; one build after another drifts with the PC's load.
- Native check: tools/windows/start.ps1 (supervisor) with the branch release sends .br / .gz / plain by Accept-Encoding,
  Vary + immutable kept; all 310 precompressed files unpack to their originals. Windows curl.exe cannot decode br.
- **Live updates (2026-12-08, owner "the things more live"):** refresh on return = app-wide `refetchOnWindowFocus`
  predicate (src/api/refreshOnReturn.ts; visibilitychange + window focus, 2 s throttle, skips admin keys and random lists);
  one Jellyfin socket per browser (src/api/live/connection.ts on socket.ts = the admin's liveSocket + setStarted; one Web
  Lock per browser, BroadcastChannel per user, released on sign-out, pagehide, 5 min hidden); messages -> cache in
  src/features/common/liveUpdates.ts. Admin must move onto the shared connection (two sockets of one session can crash Jellyfin).
- **Measured (tools/perf/live.mjs, Home, 8097, no scan; an earlier scan run overloaded the machine with three heavy
  jobs at once: every heavy job now goes through `node tools/heavy-lock.mjs run`):** socket at rest 4 KeepAlive frames
  and ~200 bytes a minute, main thread 65 vs 63 ms a minute (no measurable cost); another device's change arrives in
  0.5-0.6 s and Home is updated 1.6-1.9 s after the call; one refresh = 11 GETs (+11 preflights when not cached), ~26 KB;
  focus and scroll kept, no spinner; nothing read while hidden; return to Home = 26 requests / 28 KB as before.
  The crash zeroed a release being written (releases/live-1/server.js): check build outputs for zeroed files after a crash.

## TV WebView, low-end emulator (2026-12-09, measured by the Android engineer; their raw JSON in shots/out/android/tv/)

Emulator, not real hardware: Android 16 TV, WebView 143, x86 cores, software GPU, 2 GB, 960x540 CSS @2x. Production build served by
`vite preview` first, then rerun on the production server.js (bytes came out identical: scripts compressed in both); test server 8097;
working tree at the time (included the uncommitted live updates). Same metric definitions as startup.mjs; key-to-paint = adb Right press
to double rAF.

| What | 2 cores | 1 core |
|---|---|---|
| Cold launch to first Home card | 2.4-3.1 s | 2.4-3.1 s |
| FCP / LCP | 1.1-2.0 s / 2.0-3.5 s | same range |
| Key-to-paint median, as is | 57 ms | 69 ms (7 long tasks per 8 presses) |
| ... with "TV mode" CSS (no transitions, animations, filters, card scale) | 45 ms | 41 ms, no long tasks |
| ... plus backdrop hidden | 27 ms | 26 ms |
| Burst of 20 Right at 60 ms | 55-60 fps, no gap > 50 ms (row of 8) | |

- Cold Home bytes (cache off): scripts 403 KB / 67 req, images 1082 KB / 31 req (shown at 1.42x the pixels needed), XHR 71 KB / 36 req
  plus 36 CORS preflights, fonts 48 KB, CSS 22 KB.
- Memory: app PSS ~90 MB; WebView renderer PSS 130-140 MB after cold Home, 160-214 MB after key browsing; JS heap 18 MB; 676 DOM nodes,
  11 Home rows.
- Their conclusion: the backdrop change on each focus is the biggest drawing cost on TV; a TV mode (no transitions/filters/scale, delayed
  or smaller backdrop, smaller image sizes, Jellyfin through the site's own origin to drop preflights) is worth it. Needs confirming on a
  real low-end TV or stick; these are the numbers to compare against.
- Rerun with the production server.js (live-1's server.js with their build as DIST_DIR, port 8094, perf.env settings; bcf0eaa +
  working tree of 2026-12-09 00:00), 2 cores, OBSERVE copied from startup.mjs. Raw: shots/out/android/tv/start-2core-server*.json.
  | What | TV emulator | Desktop baseline (Edge, 1920x1080) |
  |---|---|---|
  | Fresh load, cache off: FCP | 1136-1164 ms | 140 ms |
  | First Home card | 1266-1378 ms | |
  | LCP | 2764-2828 ms | ~1.7 s |
  | Long tasks | 0-13 ms | |
  | Wire bytes | 1.64 MB | 1477 KB |
  | App cold launch (process from nothing, HTTP cache warm) to first card | 2.6-3.5 s (median ~2.8 s; 0.9-1.3 s of it is app + WebView start) | |
