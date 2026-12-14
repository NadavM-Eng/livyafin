# Engine split plan

This plan moves the player engine's decisions into pure functions, so the side effects stay in a thinner class. It is a plan only, and nothing is changed yet. Line numbers are those of `engine.ts` at 3611d5de (1453 lines).

## 1. Inventory

**Already pure, with tests, and called by the engine.** Some gain a function or two below; none is reshaped.

- `fallback.ts`: the ladder (`initialLadder`, `stepDown`, `restartFlags`, `describePath`, `transcodeReasons`).
- `nextUp.ts`: autoplay, countdown, end of item and the Previous rule.
- `segments.ts`: `evaluateSegments`.
- `queue.ts` helpers: `isSameMedia`, `queuePosition`, `queueForPlayedItem`.
- `trackSelection.ts`, `browserDecode.ts`, `quality.ts`, `playbackInfo.ts`, `videoTracks.ts`.
- `fileCheck.fileStateOf`. (`FrameWatchdogState` is pure and tested, but the engine uses it only through the timed `FrameWatchdog`.)
- `api/playback/streamChoice.ts`.
- The engine's own module helpers (`sortedSubtitleStreams`, `chaptersOf`, `defaultAudioIndex`, `flagsOf`) are pure but neither exported nor tested. Each moves with the step that uses it.

**`ProgressReporter`** (`api/playback/reporting.ts`) owns the timers and request bodies. It is shared with the music player and stays as it is. Which position it is handed is the engine's decision, and that decision is tangled (row A below).

**Decisions tangled with side effects in `engine.ts`:**

| | Decision | Lines | Tangled with |
|---|---|---|---|
| A | The position Stopped/Progress carry when a stream is left or ends: the pending start, the element's time, or the end (Next Up). Also whether it is Failed and whether the live stream closes. | 810, 716–720, 1057–1065, 1296, 1385; the `leaveAsWatched` flag 1250–1253; `seekTo`'s pending start and clamp 1102–1113 | reading the element, a flag set around a synchronous call, three callers passing `closeLiveStream` |
| B | A stream failed: check the file first, take one rung down, refuse a re-encoded picture, or show the final error. Also where the restart resumes. | 683–740, 891 | `checkFile` fetch, store writes, `changeStreams` |
| C | A track change: switch in place, restart with a patch, or do nothing. Covers audio and forced subtitles, subtitles, the video track and quality (with their no-op guards 990, 1017), the subtitle download's restart and its saving rule 774–797, and the subtitle reuse key 1022–1025. | 774–797, 924–1025 | saving the choice, backend calls, store writes |
| D | Direct play's audio track: select a track id, accept, or fail. | 640–658 | backend tracks |
| E | The tracks an entry starts with: source, audio, subtitle, `subtitleChoice` and the store patch. | 389–428 | item fetch, store writes |
| F | The stream plan from a PlaybackInfo answer: the URL with the video stream, the decode plan, the burned-in subtitle, the report state and the store patch (`videoCopy`). | 520, 554–560, 581–589, 601–624 | `createBackend` await, store writes |
| G | Small ones: Next Up's index (skip the playing item) 1211–1214; the Back chain 1274–1292; the buffered end 1382–1384; the re-seek after load 1078; Retry's resume point 754; `onEnded`'s inputs 1297–1299. | as listed | store reads, the element |
| H | The queue: one item or a built queue 268–295; cinema intros only from 0 298; `advance` skipping unplayable entries and exiting at the end 451–461. | as listed | item and queue requests |

## 2. Shape

- **Plain functions only:** no classes, interfaces, state machines or new layer. Each function takes values, including prefs passed as an object (never `getPrefs()` inside), and returns a value. The engine calls it and carries out the answer.
- **Where they go:**
  - A goes in a new `leave.ts`. It has no home today, and the engine and its tests are its two users.
  - B goes in `fallback.ts`; C, D and E in `trackSelection.ts`; F in `playbackInfo.ts`; G in `nextUp.ts` (Next Up's index and Back) and in the engine as one-line helpers; H in `queue.ts`. No other new files.
- **What the class keeps:**
  - the `<video>` element, the backends, the generation counters (`session`, `gen`, `loadedGen`, `failedGen`) and all timers;
  - every await and request (item, PlaybackInfo, segments, sessions, `checkFile`, subtitles);
  - store writes, the reporter's lifecycle, the held frame, the media session, the wake lock and toasts.
- **Unchanged:** the whole public API, including `video`, `attachSurface`, `setContentScale`, `start`, `stop`, `next`, `previous`, `previousButton`, `playQueueIndex`, `retry`, `reloadWithSubtitle`, the track, transport, segment and Next Up commands, `handleBack`, `positionMs`, `trickplayImage`, `watchStats`, `capabilities`, `deviceProfile` and `debugFail`. The store's shape and `README.md`'s contract. The controls and the UI are not touched.
- **Size:** `engine.ts` loses about 200 lines and the pure files gain somewhat less, so the source stays about the same size and the tests grow.

## 3. Pilot: row A, "what is reported when a stream is left"

**Why this one.** It has the longest bug list:

- Stopped at 0 wiped the resume point (the pending start);
- two Stopped reports for one item;
- WebKit's detach `pause` was reported as progress;
- Progress after release;
- the stop order;
- tonight's Next Up episodes left unplayed.

It also writes the owner's own data: resume points and watched marks. Fallback (B) is second.

**Before.**

- `positionMs()` and `endMs()` read the element.
- `teardownStream` picks between them through `leaveAsWatched`, a flag `playNextUp` sets around a synchronous `playQueueIndex` call. That only works because `playEntry` tears down before its first await, and the review tonight called it fragile.
- `failFinal` reads its own position.
- `closeLiveStream` is an option at three call sites.

**After.**

- `leave.ts` exports `leaveReport({ cause, clock }) → { positionMs, failed, closeLiveStream }`.
  - `cause` is one of `'stop' | 'move' | 'next-up' | 'restart' | 'failed'`.
  - `'next-up'` keeps today's guard: the end only when it is known (above 0), else the current position (Live TV).
  - `clock` is `{ pendingStartMs, currentTimeS, durationS, itemDurationMs }`.
- `leave.ts` also exports `playerPositionMs(clock)` and `endPositionMs(clock)`, the rules behind `positionMs()` and `endMs()`.
- The engine gets one `clock()` reader. `teardownStream(cause)` replaces `teardownStream({ closeLiveStream })` and still writes `lastReport`.
- `failFinal` keeps its own order (error screen, detach, then the report): it only asks `leaveReport({ cause: 'failed' })` for the values and does not go through `teardownStream`.
- `playNextUp` passes `'next-up'` to the first `playEntry` only, through a private `playIndex(index, positionMs, force, leaving)` that `playQueueIndex` and `retry` share, and the flag is deleted. It is not passed on to `advance`, which is what today's flag does too: if that entry were skipped, the later teardown reports the current position.
- `seekTo` stays as it is: its clamp is one expression with no bug history, and moving it would add a function for nothing.
- The order of events and the generation guards stay in the class. They are side effects by nature, and the engine-level test in step 1 pins them.

**Proof, in this order.**

1. **Pin today's behaviour before moving anything.**
   - Generalize tonight's faked-server engine test into one engine test file for leaving (`leaving.test.ts`, which replaces `nextUpWatched.test.ts`).
   - Cases:
     - Next Up leaves Stopped at the end;
     - Next and Previous leave it at the current position;
     - stop or Back while loading leaves it at the resume point, not 0;
     - a seek made during load is kept on exit;
     - the final error is `Failed: true` at the position;
     - a track or quality restart sends one Stopped with the live stream kept open, and `stop()` closes it;
     - an ended item sends Progress at the duration;
     - an Infinity duration (Live TV) falls back to the item's runtime, and Next Up with no known end reports the current position;
     - exactly one Stopped goes out per entry left.
   - All of these must pass on the code as it is.
2. **Move the code.** Add table tests for `leaveReport` and `playerPositionMs`. The step 1 tests must pass unchanged.
3. **Same request bodies on the throwaway server (8097).**
   - Record every Start, Progress and Stopped body (minus session ids and times) over one fixed script: play 3 s, seek, Next, a faked Outro so Next Up plays, then stop.
   - Record it once before the change and once after; the diff must be empty, as tonight.
   - One video at a time, a few seconds each, under the heavy-job lock, signed out after.
4. **The existing checks.**
   - `playback.spec.ts`: one Stopped per item left, one PlaybackInfo per move.
   - `playback-direct`, `playback-engines` and `playback-unavailable`.
   - The PLAYBACK_MATRIX "progress" and "stop / resume" columns for three rows on 8097: native direct play, an hls.js remux and the library's decoded sound.
   - Finally `npm run check`, `typecheck` and the playback unit tests.

## Where it stopped

A (leaving, ce88fda) and B (fallback) are done. C to H wait for a later session, which starts with C below.

The pattern that worked:

- the faked-server engine tests in `engine.test.ts` pin today's behaviour first;
- deliberately breaking each rule must make one of them fail;
- the request bodies on 8097 must match before and after, normalized as described in `../AGENT-NOTES.md`.

## 4. Order for the rest

Each step is its own patch with the same pattern: pin first, move, then the same request bodies.

1. **A, leaving:** the pilot above (committed ce88fda).
2. **B, fallback.**
   - `fallback.ts` gains `onStreamFailure({ ladder, request, failure, fileState, positionMs }) → check-file | restart(request) | refuse-video | final(error)`.
   - Tests to pin first: a deleted file errors at once with no ladder; start timeout; track activation; a chosen picture the server would re-encode; the message at the end of the ladder; the resume point.
   - This is the step that most cuts the need for Docker, since codec failures can then be faked in a unit test.
   - Built: `onStreamFailure(f) → check-file | refuse-video | restart(ladder, positionMs) | final(step, error)`. The transcode poll's own refusal (a picture the server re-encodes after all) stays a one-line check in the class.
3. **C, D and E, tracks:** `trackChange` decisions (`audioChange`, `subtitleChange`, `videoChange`, `qualityChange`), `directPlayAudio`, and `entryTracks` in `trackSelection.ts`.
4. **F, stream plan:** `streamPlan(request, resolved, caps, prefs)` in `playbackInfo.ts`.
5. **G and H, the small ones:** `nextUpIndex` and `backAction` in `nextUp.ts`, the queue rules in `queue.ts`, and the rest as one-line helpers.

**What stays in the class for good:** everything with a time, an await, an element or a server in it.

The returning bug classes in that remainder are a stale event or answer from an older stream, and the teardown order. They are tested at the engine level with the faked server, not as pure functions.
