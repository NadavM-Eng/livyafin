# Status

What works now, how it is checked, and the known problems and limits. Live progress (what is being worked on, what waits for the owner, what comes next) is tracked outside the repository, on the owner's status page.

Related documents: [README.md](README.md) (index), [DEVIATIONS.md](DEVIATIONS.md) (every difference from the TV app), [ARCHITECTURE.md](ARCHITECTURE.md), [TOOLING.md](TOOLING.md) (how to run each check), [e2e/README.md](../e2e/README.md) (the end-to-end coverage table). The earlier, dated version of this page, with every recorded run and its numbers, is [history/STATUS-2026-12-14.md](history/STATUS-2026-12-14.md).

## How things are checked

| Check | What it is |
|---|---|
| unit tests | Vitest tests of logic, the generators, our server's routes and guards over the code base (`npm run test`); no browser, no server. |
| e2e | The end-to-end suite (`npm run e2e`): Playwright drives the app against a throwaway Jellyfin and asserts behaviour (addresses, focus, ARIA state, server state), never pixels. Projects: `desktop`, `keyboard` (fails on any pointer event), `phone` (390x844, touch), `writes` and `admin` (Chromium), `firefox` and `webkit` (a smoke subset), `iphone` (WebKit with touch). The player specs run in headless Edge for its codecs. A tag says where a test may run, not that it has run there. |
| crawler | The screenshot crawler (`npm run shots`): a picture and a health report of every scene, in English or Hebrew. |
| playback matrix | `src/features/playback/engine/PLAYBACK_MATRIX.md`: each test file played in headless Edge and Chrome, and partly Playwright's Firefox, with the server's own report of what it converted. |
| looked at | An agent drove the page in a headless browser and looked at the pictures; no test keeps checking it. |
| the owner | The owner used the change on the live build and answered in words. |

Every browser an agent runs is headless and muted, on one Windows machine, against throwaway Jellyfin servers (10.11 and 12). See "Limits" for what that leaves out.

## Does it work?

Yes, as far as those checks can tell. Every feature of the TV app that the project ported is built and wired into one app, and the web-only parts are built too: the admin panel, Request content, the release calendar, sign-up with approval, the item editor, the Help guides and the Windows-native hosting. Several server features are off until their server key is set (the switches table in [ARCHITECTURE.md](ARCHITECTURE.md)). Not known: real Safari and iOS, the oldest supported browser versions, real phones and tablets beyond the owner's own use, HDR displays, a real microphone, and writes to a real Seerr.

## Features

| Feature | Checked by | Not verified, or known gaps |
|---|---|---|
| **Setup and sign-in**: server list, Add Server, the people list, password, PIN, switching users, a click signs in a person without a password, "Stay signed in" | e2e `signin`, `accounts` (desktop, phone, keyboard; smoke in `firefox`, `webkit`, `iphone`); unit tests of the press rule | The click sign-in is tested with a mocked people list. Switching between two real servers. PINs are stored as plain text, as upstream (Q-16). |
| **Quick Connect**, the "someone wants to sign in as you" pop-up, QR one-tap at home | e2e `accounts` (a code approved through the API signs the app in); unit tests of the server routes | The pop-up and the QR one-tap are off until `QC_POPUP_ENABLED` / `QC_ONE_TAP`. A real QR scan away from home; a real phone. |
| **Preset server** (`JELLYFIN_URL`: the app opens on that server's sign-in) | a container run against the throwaway server; server unit tests | Anyone who opens the address sees the server's public people list (Q-15). |
| **App shell and drawer** (rail, phone sheet, the drawer over the page, Back on inner pages, Escape) | e2e `drawer`, `navigation` (Back and Escape restore scroll and focus; keys pressed while a page loads), `context-menu`; smoke in three engines; unit tests of the drawer rules | The drawer's look over the page has no assertion beyond the page not moving. |
| **Home** and its customization | e2e `home`, `home-settings` (reorder handle with real touch gestures); crawler | Rows show as they arrive, not all at once (Q-5). |
| **Backdrop and its colours** | unit tests of the colour sampling with fixtures | Images over 4096 pixels, and a JPEG decoder that differs from Android's (possibly Safari's), can give other colours. |
| **Libraries and browsing** (tabs, grids, sort, filter, view options, letter column, Favorites) | e2e `browse`, `grid-stability` (real scrollbars), `drawer`; crawler | Two rules hide a page's header: scrolling or keyboard focus (Q-24). A grid builds its cards anew when its column count changes; focus is put back on the same item. |
| **Detail pages** (movie, series overview, episode, person, box set, playlist) | e2e `detail`, `series` (desktop, phone, keyboard, writes, three engines); crawler | A real trackpad or free-spinning wheel on the episode strip. A grid-layout audio playlist shows placeholders for songs without their own image, as upstream. |
| **Item editor** (administrators, `/item/:id/edit`) | e2e `item-edit` on a dummy film of the throwaway server; unit tests | The owner's real library; deleting with files on real media. |
| **Search and voice search** | e2e `search` (three engines, iPhone), `voice-search` (a stand-in for the browser's speech recognition); unit tests of the on-device path | A real microphone; the on-device model in Firefox or a real Brave window. A Live TV program in the results plays its channel; upstream opens the program dialog. |
| **Playback: direct play** | e2e `playback`, `playback-direct` (Matroska direct, HDR10 on an SDR display where the browser decodes HEVC Main 10), `playback-engines` (an H.264 clip in Firefox and WebKit), `playback-unavailable`; playback matrix | Which HEVC decoder (hardware or software) does the work. Real Safari, a released Firefox. |
| **Playback: remux and transcode** (HLS through hls.js) | e2e `playback-direct` (second audio track as a remux with the streams copied), `playback-quality`, `playback-video-track`; playback matrix | A full video transcode is not in the e2e suite. Playwright's WebKit on Windows has neither Media Source Extensions nor native HLS; Safari's native HLS never ran. |
| **AC-3 and E-AC-3 decoded in the browser** (preference `webDecodeAudioInBrowser`, on by default) | unit tests (`browserDecode`, device profile); the library's own specs in Edge and Chrome; looked at against the real server, read-only | Firefox, Safari, a browser with its own AC-3 decoder. |
| **Subtitles**: text (each line in its own direction), ASS through JASSUB, PGS drawn in the browser; VobSub and DVB burned in by the server | e2e `subtitles-bidi`, `subtitles-skip` (frames recorded with animations on), `playback-direct` (PGS drawn on a canvas), `playback-subtitle-style`; playback matrix | Large real PGS tracks (only small synthetic ones). The style options with real image, ASS or burned-in subtitles. `subtitles-bidi` in Firefox and WebKit. |
| **Player controls** (the web layout: one strip that does not darken the picture, fixed button order in every language, panels, favourite, volume on Up and Down, double click for fullscreen, the address follows the queue, the episode change keeps the picture) | e2e `playback-layout` (strip height, button order, no overlap, English and Hebrew, interface scale 50 to 200 %, touch sizes), `playback`, `slider-mouse`, `player-touch`; unit tests | Headless Edge only: these specs do not run in Firefox or WebKit. Arabic. A slow double click. In a narrow one-row window the volume slider is cut while a Skip button shows (`playback-layout` records it as an annotation). |
| **Trickplay, media segments, Next Up and queues** | unit tests; e2e `playback-layout` (Skip button placement, the queue panel); playback matrix | Trickplay, skipping a segment and the Next Up countdown are not in the e2e suite. Cinema-mode intros never ran (needs an intro plugin). |
| **Live TV** (guide, program dialog, channels, DVR schedule, recordings) | e2e `livetv` (three engines), `drawer`; crawler | Recording and timer actions are never run by any test or agent (a test recording once filled a disk): every such request is answered inside the test browser. |
| **Music** (mini player, Now Playing, lyrics, the queue) | e2e `music` (desktop, phone, three engines, iPhone) | The shared item menu does not offer Play on an album or artist outside the music and playlist pages. No filter or full view options on the music library tabs. |
| **Photos, slideshow, in-app screensaver** | e2e `photos` (three engines, iPhone); looked at | The viewer on a real server. Fullscreen and the wake lock (not testable headless). |
| **Discover (Seerr)** | e2e `discover` (invented Seerr answers in the browser; the real Seerr is refused), `requests-gone` | Writes to a real Seerr. Discover shows only while the person's Seerr account answers through our server (server mode). |
| **Request content** (`/requests`, the access asks, the request switch) | e2e `requests-search`, `requests-gone`, `admin-seerr-access`, `admin-request-switch` (our real routes on the dev stack, a Seerr stand-in); unit tests | Off until `SEERR_SERVER_MODE`. The real Seerr; a person who may auto-approve. |
| **Settings** (quick rows and subjects, Settings as a panel over a copy of the page, the sliders) | e2e `settings` (theme in three engines and iPhone, the panel, sliders under touch and mouse), `slider-mouse`, `preferences`; unit tests (`topics.test.ts`: no row lost) | Real Safari or a real phone. |
| **Settings that follow the person; the administrator's defaults and presets** | unit tests (layers, sync, the off path, the admin model) | Off until `SETTINGS_SYNC_ENABLED` / `SETTINGS_DEFAULTS_ENABLED`. A browser holding real old values; Jellyfin's display preferences under load. |
| **Themes** (the 8 upstream themes) | e2e `preferences`, `settings` | A full crawl in all eight themes. |
| **Languages and right-to-left** | 42 locale files from upstream; web-only strings translated to Hebrew (`src/i18n/extra/he.json`, `extra/admin/he/`); e2e `preferences` (Hebrew sets right-to-left); values such as ".25" and "100 Mbps" read in order (e2e in three engines; unit tests); Hebrew crawls | Languages other than English, Hebrew and Arabic on screen. Other languages show web-only strings in English. A Hebrew reader has not read every text. |
| **Keyboard and spatial navigation** | e2e `keyboard` project; unit tests of the navigator | The oldest supported Chrome and Firefox. |
| **Touch and phone layout** | e2e `phone`, `iphone`, `phone-back` (Back closes the top overlay where `CloseWatcher` exists), `phone-sheets`, `player-touch`, `layout` (no horizontal overflow); real one-finger gestures through Chromium's debugging protocol; a headless Android emulator with real touch | Real phones and tablets, pens, iOS. Back closing an overlay works only where `CloseWatcher` exists (not Safari or Firefox). |
| **Installable app** (web app manifest, icons) | `tools/web-manifest.test.ts`; a server test that they are served | Installing to a home screen. The manifest's theme colour is fixed to Purple's. |
| **Admin panel** (ten subjects and Statistics) | the `admin` e2e project on its own throwaway server: `admin-*` specs, among them `admin-live` (socket updates) and `admin-plugin-host` (a hostile plugin page under the real policy); unit tests of the models, gate and live reducer; crawler scenes | A server with a long plugin history and real Playback Reporting data; themes other than Purple; a real touch device. It lacks parts of Jellyfin's dashboard: per-title subtitle and lyrics editors, collection and playlist editors, creating Live TV timers (never), backup download and delete. |
| **Sign-up with approval, password reset** | unit tests of the engine and server routes; e2e `admin-signups` (our real routes on the dev stack and the throwaway Jellyfin) | Off until `SIGNUP_ENABLED`. Mail is not sent (`server/signup/mail.ts`). |
| **Release calendar** (`/calendar`, the Jellyfin Enhanced plugin's API) | unit tests (`src/features/calendar/*.test.*`); crawler scenes with invented answers, English and Hebrew | No e2e spec (the test servers do not run the plugin). Firefox and WebKit; a real Seerr request; Play clicked through. |
| **Help guides** | e2e `help`; unit tests | A Hebrew reader; a real phone. |
| **Production server and Docker image** | server unit tests (headers, CSP, the Seerr picture proxy, static files, `/healthz`); a container run against the throwaway server | nginx in front of it was never run. |
| **Windows-native hosting and tray app** | unit tests (`tools/windows/native-lib.test.ts`); the scripts run on one Windows PC | Any other PC; Windows Server; the start-up trigger (needs an elevated shell). |

## What the browser plays by itself

From the playback matrix: the device profile built inside each browser, and the throwaway server's answer for every test file. "Direct": the file is sent as it is. "Repackaged": the server copies the streams into another container. "Audio converted": the video is copied and only the sound is encoded. "Re-encoded": the picture is encoded again, the expensive case.

| Source | Edge and Chrome (desktop Chromium) | Firefox (Playwright's build) | WebKit (Playwright's build on Windows) |
|---|---|---|---|
| MP4 with H.264 and AAC; WebM with AV1 or VP9 | direct | direct | direct |
| Matroska with H.264 or HEVC and AAC | direct | direct by the server's answer; this build cannot decode HEVC and falls back to a re-encode | repackaged (H.264); HEVC re-encoded |
| Matroska with AC-3 or E-AC-3 sound | direct, the sound decoded in the browser, where the decoding library works and `webDecodeAudioInBrowser` is on; otherwise audio converted | audio converted (decoding in the browser not tried) | audio converted (decoding in the browser not tried) |
| HDR10 on a display that is not HDR | direct (the browser converts it for the display) | re-encoded | re-encoded |
| A text or ASS subtitle chosen | direct, drawn in the browser | the same | repackaged |
| A PGS subtitle chosen | direct, drawn in the browser | the same | repackaged, subtitle for the browser |
| A VobSub or DVB subtitle chosen | re-encoded with the subtitle burned in | the same | the same |
| The second audio track of a file | repackaged, streams copied (the first track: direct), unless the browser decodes the sound itself | the same | repackaged |
| MPEG-2; MPEG-4 ASP in AVI | re-encoded | the same | the same |

The Debug page's "Measured Playback Support" shows what a given browser does.

## Limits: what cannot be tested here

| Item | Why not |
|---|---|
| Real Safari and iOS | No Apple device. Every WebKit result comes from Playwright's WebKit on Windows, which also fails the Matroska probe clips, so Matroska direct play stays off there. |
| The oldest supported Chrome (119) and Firefox (128) | Not installed; Playwright's browsers are newer. Guard tests keep out the CSS they lack (`tools/css-engine-baseline.test.ts`). |
| Hardware HEVC decoding, HDR and Dolby Vision output | Needs a visible window or an HDR display; the machine allows neither. |
| A released Firefox | Only Playwright's build, which has no HEVC decoder. |
| Real phones, tablets and pens | Touch is emulated in desktop browsers or on a headless Android emulator; a real moving touch can be sent only in Chromium. |
| How an animation looks, in the e2e suite | The suite switches animations off; motion is judged from frames recorded at normal speed (T-62). |
| Layout that depends on the scrollbar's room | The suite's browsers hide scrollbars; `grid-stability` starts its own browser with real ones. |
| Writes to a real Seerr or the real Jellyfin | Used read-only with a limited test account, if at all; tests run against throwaway servers and a Seerr stand-in. |
| Live TV recordings and timers | Forbidden: a test recording once filled a disk. |
| Comparison with the TV app | `npm run shots:compare` needs the TV reference pictures, which must be captured again with `tools/refshots` before it can compare. |

## Known problems

| Problem | Source |
|---|---|
| A finger swipe that first goes more than 10 dp sideways and then up belongs to the slider it started on: the page does not scroll and the value follows the finger. | `src/ui/lib/touchIntent.ts`; T-56 |
| The name label under a person or server circle opens the menu on right-click but not on a touch long-press. | `src/ui/cards/UserCircleCard.tsx` |
| `Slider` once threw an unhandled NotFoundError from `setPointerCapture` during a synthetic touch drag; the call is not guarded. | `src/ui/inputs/Slider.tsx` |
| `ListItem` slots with element children and the Live TV view-options title trim text with `text-box`, which Firefox 128 does not know: there they keep full line boxes. | `t-trimBox` in `src/theme/global.css` |
| Previous is greyed out on the first queue entry, so on a single movie it does not restart the item; upstream restarts it. | O-65, T-88 |
| A subtitle the server burns in (VobSub, DVB) stays where it was authored and can be covered by the control strip; text and PGS subtitles move up with the controls. | DEVIATIONS.md, Subtitles |
| The app handles no remote control from another device and no server message toasts. | DEVIATIONS.md; O-30 |
| A tapped admin chip's tooltip stays while the page scrolls on touch. | `src/ui/web/TipLayer.tsx` |
| A person's setting can lose to a default set "now" when their device's clock runs behind (accepted). | `tools/settings/AGENT-NOTES.md` |
| In server mode our server holds a Seerr key that acts as Seerr's owner for the admin side, and through Seerr's settings it can reach Seerr's own Jellyfin key; it never acts as the administrator for a viewer. | Q-59; [spec/auth/seerr-no-sign-in-plan.md](spec/auth/seerr-no-sign-in-plan.md) |
| In an Android TV browser the app is hard to use: the browser's cursor is awkward, some controls do not work well with the remote's arrows, and the Settings panel cannot be closed with the remote. | the owner's report |
| Jellyfin 10.11 keeps records for a folder that is missing or empty, and deleting a library can fail on a watch-data constraint (Jellyfin issues 14680 and 15343, fixed in 12). | O-104 |
| The "Watch live" Home row is missing from crawl pictures: the test guide starts every programme on the hour or half hour and the crawler's clock is frozen at 20:00. | `tools/testserver/guide.mjs`; the crawler |
| The `playback-engines` test once left its clip marked played after a WebKit run, although the fixture restores it. | e2e |
| `npm audit` reports findings in development tools whose only offered fix is a forced downgrade of the build tool and test runner; they are not forced. | T-35, Q-27 |

Other differences from the TV app, deliberate or forced by the browser, are in [DEVIATIONS.md](DEVIATIONS.md).
