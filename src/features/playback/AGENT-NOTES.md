# Playback engineer's notes

Rules that still bind, for the playback agent (`.claude/agents/playback.md`). Read first in every playback task;
history goes to `docs/history/PROJECT-LOG.md`, not here. The engine's contract is `engine/README.md`; real-media results
are `engine/PLAYBACK_MATRIX.md`; upstream behaviour is `docs/spec/05-playback.md`.

## How it is put together

- **Routes.** `/play/:itemId` -> `PlaybackPage.tsx`, `/play/list/:itemId` -> `PlaybackListPage.tsx`. Each builds a
  `PlaybackDestination` (`engine/destination.ts`), calls `usePlaybackSession(dest, back)` (starts on a new
  destination, stops in a *layout* cleanup: WebKit pauses a removed `<video>`) and renders `PlayerView`.
- **Engine** (`engine/engine.ts`, one instance, `getPlaybackEngine()`, state in `usePlaybackStore`): `start` ->
  item, queue, intros, `playEntry` -> stream choice -> `changeStreams` = one `POST PlaybackInfo` -> backend
  (`backends.ts`: progressive / hls.js / native HLS / eac3) -> `ProgressReporter`. Every queue move ends in
  `playEntry` on the SAME element. `gen` guards stream events, `session` guards a whole start.
- **Queue moves** hold the last picture (`holdFrame()`, `[data-player-held-frame]`) until the new stream plays.
- **Address follow** (`PlaybackPage`): a new item `navigate(replace)`s to `/play/<id>` with history state
  `playbackFollowsQueue`, keeps the running destination (so the session key does not change) and calls
  `skipNextPageFade()` first.
- **Dev hooks** (DEV only): `window.__playback = { engine, store }`, `window.__playerUi = { setDialog }`.

## Rules

- Next is greyed out (aria-disabled, still focusable) on the last entry, as upstream. Previous is greyed out on the
  first entry (owner request; upstream restarts the item instead).
- A move between entries never blanks or fades the page and keeps the controls' state (a chapter pick still hides
  them, as upstream). `holdFrame()` checks for an empty element BEFORE it releases the canvas it holds.
- Exactly one Stopped report per item left, one PlaybackInfo per move (`playback.spec.ts`).
- What a left stream reports (position, Failed, closing the live stream) is decided in `engine/leave.ts`
  (`leaveReport`, cause `stop | move | next-up | restart | failed`); the engine only reads its `clock()` and sends it.
  Next Up's play reports the entry it leaves at its END, so the server marks it played; upstream reports the credits'
  start (under the 90 % mark) and leaves it unplayed. Pinned at engine level by `engine/engine.test.ts`.
- Engine split (`engine/SPLIT-PLAN.md`): decisions move into pure functions one row at a time, each pinned by an
  engine-level test first and checked by diffing the Start/Progress/Stopped bodies on 8097 before and after.
- A mouse click on the picture waits 250 ms (`useMouseClickGate.ts`): a double click is fullscreen, never play.
  Mouse movement brings the controls back after a key hid them (`overlayHovered` counts only while the strip shows).
- Subtitles hide at a skip and come back when the seek lands (`useSeekHold.ts`, `engine/seekHoldState.ts`).
  Up/Down = volume; Tab/Enter show the controls.
- Track flags use our own strings (`default_track`, `forced_track`, `external_track`), never the server's
  `Localized*` words (they broke Hebrew names; `34c3da4`).
- What follows a stream failure is decided by `onStreamFailure` (`engine/fallback.ts`); the engine only carries it out.
  Every stream failure first reads one byte of the file (`engine/fileCheck.ts`): 404/410 -> kind `unavailable` at
  once, no fallback ladder; hls.js reports its first failed segment (`onStartError`) so this does not wait ~30 s for
  its retries. A removed item (GET /Items or PlaybackInfo 404) is `unavailable` too. Item and PlaybackInfo calls
  time out after 30 s (kind `timeout`). `ui/UnavailableNotice.tsx` offers "Request it" when the address has
  `?req=movie:<tmdbId>` (`nav.play(id, { req })`). Jellyfin answers 500 for an all-zero id, 404 for an unknown one.

## Phone and touch (the Android usage engineer's work; keep it intact)

- `ui/touchTaps.ts`: one tap shows or hides the controls; a double tap in the same third skips (sides) or toggles
  fullscreen (middle); a tap is at most 10 px and 500 ms. `PlayerView` ignores the `dblclick` Chrome on Android sends
  after a finger double tap.
- `ui/usePhoneStrip.ts`: a reduced strip on narrow or short touch screens; `ui/MoreSheet.tsx` holds the rest
  (`data-phone-strip`, `data-more-row`). A desktop with a mouse never gets it.
- Back closes the topmost player sheet or panel (`src/ui/lib/useCloseOnBack.ts`). Text subtitles have a minimum size
  on the phone query (`engine/subtitles/style.ts`).

## Sound decoded in the browser (`eac3-web-player`)

- The library lives in its own repository beside this one (public 1.0.0; my working copy pushes to the private one,
  which also holds its plan, research and `docs/LOG.md`). Here it is a packed tarball,
  `vendor/eac3-web-player-<version>.tgz`, never a `file:` link (npm makes that a junction). To update: `npm pack
  --pack-destination <this repo>/vendor`, delete the old tarball, `npm install --save ./vendor/<new>.tgz`,
  `npm run gen:licenses`, then `git checkout -- src/api/upstream.gen.json`.
- `engine/browserDecode.ts` picks the `eac3` backend for a direct-play answer with Matroska the element cannot open,
  AC-3/E-AC-3 it cannot decode (Chromium plays those silently!), or a non-first audio track without `audioTracks`.
  Never for remote or live sources. Any library error -> `eac3-<kind>` -> the ladder drops direct play.
- `deviceProfile.ts` grows only the direct-play lists; the HLS profiles stay as they were. Preference
  `webDecodeAudioInBrowser` (Settings > Video), on by default.

## Testing

- Player specs are `@writes`: `E2E_PORT=5601 E2E_WORKERS=1 npx playwright test <spec> --project=writes`, through
  `tools/heavy-lock.mjs`, one at a time, on the 8097 throwaway server only.
- Real codecs need `test.use({ channel: 'msedge' })`. Motion: `reducedMotion: 'no-preference'` AND remove
  `style[data-e2e="no-animation"]` after load.
- Never measure "before" from files being edited (use a copy), and check a block pattern matches before trusting a
  run. Test reading and buffering on one film at real bitrate, not only the small test films.
- Frame sampling: a `requestAnimationFrame` loop recording node identity, opacity up the ancestors,
  `[data-player-cover]` / `[data-player-held-frame]` and `video.readyState`; print only changes.
- The Jellyfin 12 throwaway (8099, `tools/testserver/instances.mjs` jf12) refuses `X-Emby-Token`: send
  `Authorization: MediaBrowser Token="…"`. Other agents' scripts can take it down (`setup.mjs down --instance jf12`);
  a run that fails with connection refused there is not the code: check `docker ps` and rerun.
- The test series has Specials (2), Season 1 (6), Season 2 (4), Season 3 (5); episodes are 30 s. The stock client
  on 8097 can be driven headlessly in Edge for comparisons.

## Unverified

A visible window, long HDR media, merged episode versions, Safari / iOS (native HLS) for the held frame, a
cross-origin stream URL on a production build.

## 2026-12-13: one reporter for video and music (pass 3 row 9)
- `ProgressReporter` (src/api/playback/reporting.ts) takes a state getter; the music service uses it too (MusicReporter deleted).
- The music player's reports stay as they were: no MediaSourceId/VolumeLevel/stream indexes/LiveStreamId (optional fields left
  undefined), no Stopped for a session that never started (`release({ startedOnly: true })`), `report(ms)` for seek and track end.
- `src/api/playback/reporting.test.ts` pins order, times and the changing fields one line per request, plus exact Start/Stopped
  bodies for each player; the expected lines were written from a recording of the old code. Committed 70de829. Ponytail's
  optional move (set `startedOnly` once in the constructor) was declined by the lead.

## 2026-12-13: music start without the video probe (committed 5dacb54, header 8e9ba36)
- `audioFileSupport()` in src/api/playback/capabilities.ts: the music codecs' file answers from canPlayType alone; the full
  probe takes its `.file` answers from it, so the strings live once. musicService's `audioContainers()` is synchronous.
- Measured, headless Edge on 8097, Play to first sound: median 398 → 297 ms; probe work after the click 6 decodingInfo + 1
  clip + 82 canPlayType → 0 + 0 + 7.
- Measuring tip: `vitest run -u <path>` takes the path as -u's value and updates the WHOLE suite; put `--update` last.

## 2026-12-13: shared fullscreen hook is the frontend's
- `src/ui/lib/documentFullscreen.ts` (frontend, row 17) holds the page fullscreen state and toggle; `useFullscreen` in
  ui/useScreenModes.ts keeps only the player's parts: orientation unlock/lock and the iPhone `webkitEnterFullscreen` fallback.

## 2026-12-14: Next Up in the credits left episodes unplayed
- The owner's case came from the Android TV app, not this one: each unfinished episode had stopped exactly at its
  outro start (87-89.6 %; server MaxResumePct 90). Our port did the same. Fix: Next Up's leave reports the
  end (now `leaveReport` cause `next-up`). Checked on 8097 with a faked Outro segment (page.route on /MediaSegments/<id>,
  prefs set in-page through `usePrefsStore.setState`): Stopped at 30 s of 30, Played true.
- e2e prefs without persisting: `await import('/src/stores/preferences.ts')` in page.evaluate, then setState on `values`.

## 2026-12-14: engine split pilot A, leaving
- `leave.ts` holds `playerPositionMs`, `endPositionMs` and `leaveReport`; `teardownStream(cause)` and `failFinal` use
  it (failFinal keeps its order: error screen, detach, report). The `leaveAsWatched` flag is gone: `playNextUp` passes
  `next-up` to the first `playEntry` only, through the private `playIndex` (also used by `playQueueIndex` and `retry`).
- Body diff method: a temporary spec pauses every stream the moment it plays (capture `playing` listener), so all
  positions come from seeks; normalize ids, drop PlaySessionId, round to seconds, drop Progress at 0, collapse repeats.

## 2026-12-14: engine split step B, fallback
- `onStreamFailure` returns check-file / refuse-video / restart(ladder, position) / final(step, error); the engine keeps
  the generation guards, `failedGen` (one failure per stream), the file read and the restart. `failFinal(step, error)`.
- The engine-level tests now live in one faked-server file, `engine/engine.test.ts` (leaving + failing); its
  PlaybackInfo answer follows the request flags (direct play, else remux or transcode), so the ladder can be walked.
- Ladder body diff on 8097: `debugFail` on direct play, remux and transcode of a 90 s H.264 file (each paused the
  moment it plays), then the file answered 404 in the browser. Raw Stopped ticks of HLS streams vary by ~1 ms per run.

## 2026-12-22: crackling after audio switches (library 1.0.1)
- Not the switch and not our engine: Mediabunny 1.66.5 (inside `eac3-web-player`) lost the times of the last laced Opus
  frames of a Matroska cluster, then stretched every later packet. Depends on where the sound starts, so a switch or a
  seek only changes whether it is heard. Fixed by Mediabunny 1.66.8 in library 1.0.1; nothing changed in `src/`.
- The first audio track plays in the plain `<video>`; the first switch away from it restarts into the library, and every
  later switch stays there (`setAudioTrack`), so the server log shows only one restart.
- Measure sound with code: `createMediaElementSource` into an AudioWorklet, one steady tone per track (a jump no tone can
  make = crackle), or a real file against ffmpeg's decode per 100 ms. Always run the plain element as a control.
- A test film must copy the real file's block times: 8 frames per block AND rounded times that wobble by 1 ms. With
  steady times the old version sounded clean. `tools/lace.mjs` in the library makes such films.
- Edge's plain `<video>` garbles laced Opus in Matroska (0 of 79 blocks clean, Chrome 79 of 79). Open: route it through
  the library in Edge.
