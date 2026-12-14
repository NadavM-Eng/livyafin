# Android usage engineer's notes

Working notes of the Android agent (`.claude/agents/android.md`). Read first in every task; keep short and current.

## The device

- AVD `wholphin_phone`, kept in the git-ignored `shots/out/android/avd/` (separate from any other AVDs on the machine). Image
  `system-images;android-37.2-beta3;google_apis_playstore_ps16k;x86_64` (Android 17, Chrome 149, already
  installed; nothing was downloaded). 1080x2424 at 420 dpi = 411 CSS px wide in Chrome. 2 cores, 2 GB, no audio.
- About 1.4 GB on disk (user data). `emulator.mjs stop` removes `snapshots/`; the start flag
  `-feature -QuickbootFileBacked` keeps the emulator from writing a 2-4 GB RAM file there.
- Set `ANDROID_HOME` to the Android SDK folder of this machine first. Git Bash: also
  `MSYS_NO_PATHCONV=1`, or `/data/...` paths given to adb get rewritten.

## The TV (2026-12-08)

- AVD `wholphin_tv` of the reference-pictures tool (`refshots/out/avd`, Android 16 TV image already installed, WebView
  143, 1920x1080 at 320 dpi = 960x540 CSS px, no browser at all). Started by the scratch script
  `shots/out/android/scratch/tv/hold.mjs` on port 5590 (`-no-window -no-audio -cores 2 -dns-server 127.0.0.1`), always
  through `node tools/heavy-lock.mjs run "android: ..." -- node .../hold.mjs [steps.mjs]`; it boots, sets volume 0,
  installs the throwaway shell, maps 5173/8097, starts Vite, runs the steps (or waits for `STOP`), then uninstalls,
  stops Vite and the emulator. Lower the qemu process to BelowNormal after boot.
- Throwaway WebView shell: `shots/out/android/tv-shell/` (built with aapt2, javac, d8, apksigner; no Gradle). Back is
  forwarded as Escape; WebView debugging on, so `tv.mjs` reads the page over CDP
  (`localabstract:webview_devtools_remote_<pid>`) and presses real remote keys with `adb input keyevent`.
- Facts: Menu (82) never reaches the page; media keys do (MediaPlayPause...); `navigator.mediaSession` is undefined in
  WebView; no SharedArrayBuffer; AC-3 not in MSE; sign-in survives app restarts. The plan:
  `docs/spec/tv/android-tv-app-plan.md`.
- Speed and formats (2026-12-09): `TV_CORES=1|2 TV_SERVE=preview|both TV_LABEL=x node .../hold.mjs .../tvperf.mjs
  [.../formats.mjs]` (production build in `shots/out/android/tv-dist`, built with `npx vite build --outDir ...` under the
  lock). Sign-in via `tools/perf/lib.mjs` (device `wholphin-perf-tv`); WebView writes localStorage lazily: load a page
  and wait before `am start -S`, or the session is lost. `window.__playback` exists only in dev builds (formats use
  5173). Cross-origin images show 0 bytes in resource timing: count them with CDP Network. Results in
  `shots/out/android/tv/perf-*.json`, `formats.json`; shared with the performance engineer.

## Procedure

1. Everything in one command, under the lock:
   `node tools/heavy-lock.mjs run "android: <what>" -- node tools/android/session.mjs <scenario.mjs> [...]`.
   It starts the emulator (`emulator.mjs start`: cold boot ~40-100 s, `-no-window -no-audio`, no DNS server so
   the device downloads nothing, media volume 0, Chrome's first-run screens skipped), lowers its priority, starts a
   dev server of its own on 5612 (`ANDROID_SESSION_PORT`) with its own Vite cache, maps it with `adb reverse`,
   clears Chrome (`pm clear`: old tabs made DevTools drive a tab that was not on screen), runs each scenario with
   `ANDROID_APP_URL` set, then stops the dev server and the emulator.
2. The app on the device is `http://localhost:<port>`, a secure context like real HTTPS. `http://10.0.2.2:...` also
   works but is not one (no wake lock, no `crypto.randomUUID`): only for plain-HTTP checks.
3. Sign in: `/dev/login?server=test` (credentials stay in the dev server); the real sign-in screens use the test
   server `http://10.0.2.2:8097`. A scenario that signs in signs out at the end (`POST /Sessions/Logout`).
4. Drive with `tools/android/phone.mjs`: Playwright `connectOverCDP` (adb forward tcp:9333) to READ the page, real
   Android touch through `adb shell input` to USE it (`tap`, `swipe`, `back`, `type`). `calibrate()` finds the
   page on the screen with one tap on a transparent overlay. Two-finger gestures and quick double taps go through
   CDP `Input.dispatchTouchEvent` (two adb taps are ~0.5 s apart). `foreground()` picks the visible tab.
5. Pictures: `phone.shot('dir/name')` -> `shots/out/android/dir/name.png`. Rotation `phone.rotate()`; a 360 px
   phone: `adb shell wm size 945x2100` (then `wm size reset`).
6. `tools/android/walk.mjs` is the standard scenario (sign-in, Home, a library, a detail page, the player, Settings
   into `shots/out/android/walk-<date>/`).
7. The SDK and adb helpers are shared with the TV reference-shot tool: `tools/android/sdk.mjs`. `adb()` returns
   stdout and throws on failure unless `{ allowFail: true }`.

## Pitfalls

- `phone.goto()` is a full page load: it stops music and video and drops the user activation (a direct load of
  `/play/...` does not autoplay). Navigate inside the app (taps, Back) when the state matters.
- A tap after the page scrolled can miss (2026-12-11): `center()` scrolls the target into view, the document
  scroll moves Chrome's address bar, and the calibration taken before no longer fits ("Need help?" under the server
  list on a 411x768 phone: the tap did nothing; the same tap headless opened the Help page). Calibrate again after a
  scroll, or tap targets that need no scroll.
- Pages restore their scroll position: `center(..., { scroll: false })` can return a point off screen. `tapAt`
  refuses points outside the visible page (a tap there lands on Chrome's toolbar).
- The "No internet connection" bar (the DNS block) costs ~46 px of height: portrait viewport 411x768, landscape
  869x258. A real phone has ~40-50 px more.
- My small-target audit measures the visible box; many controls already have invisible touch areas
  (`@media (pointer: coarse)` rules). Check the hit area with `elementFromPoint` before calling one too small.
- Fullscreen on this emulator's Chrome keeps the address bar and status bar even on a bare test page: fullscreen
  and Back-in-fullscreen cannot be judged here.
- Chrome 149 here does not pass the Android font size to page text (also a bare page): the app's own Interface
  scale is the check instead.

- Checks with the admin test account (2026-12-12): `/dev/login?server=test-admin&admin=1` signs in to 8098, which the
  phone reaches only after `adb reverse tcp:8098 tcp:8098`. Delete in menus needs Settings › Interface › "Show media
  management options" on. The first page load after a day of changes can take over 30 s: raise Playwright's navigation
  timeout. The empty server list has no name and no language switch; add the test server first. A failed dev sign-in
  can still leave a session on the server: remove the "Livyafin / Chrome on Android" device with the server's API key.

## Phone rules the app must keep

Touch targets about 44 px (invisible hit areas are fine); a vertical scroll that starts on a slider scrolls the page;
no sideways page scroll at 360-915 px; dialogs and fields above the keyboard; pull-down at the top must not reload;
Back returns to the place you came from; RTL mirrors.

## Walks

- 2026-11-24, first walk (portrait 411x768, landscape 869x258, 360 px, font 1.3, Hebrew): sign-in, Home, drawer,
  long press and "more", libraries with sort/filter/view/letters, detail pages, search with keyboard, player
  (controls, seek drag, menus, chapters, queue, Next Up, subtitles SRT/PGS, rotation), music (mini player, Now
  Playing), photos (swipe, pinch, double tap), Live TV guide and program dialog, every Settings subject, slider
  scroll/drag, pull-down, Back gesture. Pictures in `shots/out/android/walk/` and `repair/`.

- 2026-11-25, fixes above checked on the emulator with real Back key, adb taps and Chrome-input double taps;
  pictures in `shots/out/android/owner/`.
- 2026-11-24, video formats (portrait, Play from the detail page, ~9 s each, Back to stop): all 18 kinds on the
  test server show a moving picture (videoWidth > 0, ~200 frames decoded in 8.3 s, screenshot pixels not black,
  audio bytes decoded). Direct: H.264 MP4/MKV, HEVC 8-bit 4K, AV1/Opus WebM, VP9/Vorbis WebM, PGS/VobSub/multi-track
  MKV. Converted by the server (hls.js): HEVC Main10 + E-AC-3 5.1, HEVC HDR10, MPEG-2 PS + AC-3, MPEG-4 ASP AVI +
  MP3, a non-default second audio track. Start 1.9-3.6 s. One Stopped report each; no server session left
  converting. Also Home card menu Play, a start in landscape, rotation during loading: all fine. This Chrome:
  HEVC Main10, HDR, MPEG-2, AVI, AC-3, E-AC-3, DTS unsupported; HEVC Main 8-bit, AV1 (also 10-bit), VP9 supported.
  Method: `getVideoPlaybackQuality()`, `webkitAudioDecodedByteCount`, `window.__playback.store` (playMethod,
  transcodeReasons, fallbackPath), the PlaybackInfo answer, `/Sessions` after the stop.

## Faults

All found in my emulator walks (from 2026-12-11, also note who found a fault: owner, me, another agent).

| Fault | Fix and commit | Guard |
|---|---|---|
| Card "more" button: bare 28 px circle, near misses opened the item | 44 px hit area (85cde97) | `context-menu.spec.ts` "finger-sized (44px)" |
| Android Back with an overlay open left the page | `src/ui/lib/useCloseOnBack.ts` (CloseWatcher) in Dialog, DropdownMenu, the drawer sheet, PlayerSheet, photo panels (7d289eb) | `useCloseOnBack.test.ts`, `phone-back.spec.ts` |
| Player: a double tap on a side skipped AND went fullscreen | `touchTaps.ts`; PlayerView ignores Chrome's dblclick after a finger press (7d289eb) | `touchTaps.test.ts`, `player-touch.spec.ts` |
| Player strip: 14 buttons of 28-35 px on a phone | phone strip + `MoreSheet.tsx` (7d289eb) | `playerLayout.test.tsx` "the phone strip" |
| Tabs 25 px tall | 41 px touch area on coarse pointers, `TabRow.module.css` (7d289eb) | `browse.spec.ts` "a tab takes a press" |
| Letter bar 14 px letters | slide along it, `AlphabetPicker.tsx`, `letterAt.ts` (7d289eb) | `letterAt.test.ts`, `browse.spec.ts` "sliding a finger" |
| Playlist row buttons 12-17 px wide | 28 px on touch (7d289eb) | none |
| Text subtitles ~10-12 px in portrait | phone floor 2/3 of the size setting (7d289eb) | `logic.test.ts` |
| No web app manifest | `public/manifest.webmanifest` (7d289eb) | `tools/web-manifest.test.ts` |
| Back from Home after a fresh sign-in returned to the server list | `setupRunLength` (7d289eb) | `signin.spec.ts` cold start |
| Dialogs were centred boxes on phones | bottom sheet below 600px, `useKeyboardInset.ts` (5c06e16) | `Dialog.test.tsx`, `phone-sheets.spec.ts` |
| Detail action buttons icon-only on phones | labels under icons below 600px (5c06e16) | `phone-sheets.spec.ts` |
| Browser-tab icon was Vite's logo | `tools/gen-icons.mjs` (5c06e16) | `tools/web-manifest.test.ts` |
| Address bar never hides in a browser tab (pages scroll inner boxes) | open: the owner's decision (document scrolling is a restructure) | |

## Gotchas found while fixing

- Playwright's `page.evaluate` runs as a user gesture: to open something "by code" without user activation, schedule
  it inside the page with setTimeout more than 5 s after the last tap or evaluate.
- CloseWatcher: a close request destroys the watcher; watchers made without activation are grouped (one Back fires
  them all). useCloseOnBack re-creates a watcher whose overlay stays open and acts only for the topmost overlay
  (checked 2026-11-25 with the real Back key: a menu in a dialog, a menu opened by script 6.5 s later, More -> Subtitles).

- Chrome's touch adjustment moves a press on non-clickable padding to the nearest link: an invisible touch strip must
  belong to the buttons (`::before`), not to their container.
- An async jump per letter while sliding races: the grids keep only the last answer (jumpSeq), and the slide maps the
  finger against the letters' places taken when it landed.
- Chrome sends `dblclick` (no pointer type) after a finger double tap.
- Headless Edge (e2e phone project) never goes Back on a sideways swipe (0/42 drags, any speed) and a muted headless
  Edge playing media does not show up in Windows' media controls (media keys cannot reach it). Checked 2026-12-08 for
  a one-off "player left as the swipe ended" in a full run (player-touch.spec.ts), not reproduced in 5 runs since.
- Chrome shows its "notifications" prompt on every fresh start: tap "No thanks" (563,1771 on this AVD) before
  calibrating, or calibrate() fails.

## Known limits and recommendations (not built)

- The manifest's theme and background colour are the Purple theme's (#15121C) whatever theme is chosen.
- Recommendations: an ellipsis on cut card titles; address bar hiding in a browser tab needs document scrolling (a
  restructure). Bottom sheets, phone button labels and the tab icon were built on 2026-12-08.
- At 360px a detail page with six actions wraps the sixth (More) to a second line: six columns would need ~50px and
  labels like "Unfavorite" would break mid-word.

## Unverified

Real touch latency and frame rate (software GPU here), a real notch/cutout, battery and screen-off behaviour,
hardware volume keys against the player's own volume, fullscreen and its Back, the Android font size, iOS Safari,
PIN-protected users (none in the test data), the Seerr/Discover screens (not on the throwaway server).
