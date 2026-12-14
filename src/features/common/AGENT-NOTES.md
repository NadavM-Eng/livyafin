# Frontend engineer's notes

Rules that still bind, for the frontend agent (`.claude/agents/frontend.md`). Read first in every task; keep it short,
remove what stops being true. History goes to `docs/history/PROJECT-LOG.md`, not here. Long explanations live in
`docs/ARCHITECTURE.md` (by topic; the §n below are sections of `docs/history/ARCHITECTURE-2026-12-14.md`) and
`src/features/common/README.md`; this page only points.

## My area in numbers (2026-12-12, `1f1876c`; code = .ts/.tsx without tests)

| Part | Code files / lines | CSS files / lines | Test files / lines |
|---|---|---|---|
| Pages: home, browse, detail, search, photos, music, livetv, calendar, help | 241 / 25,294 | 75 / 6,511 | 37 / 3,307 |
| `features/common` without `requests`, incl. `library` (11 / 1,735 code, 7 / 653 CSS) and `pin` | 54 / 5,392 | 12 / 1,011 | 13 / 1,001 |
| `ui` | 94 / 6,810 | 52 / 3,385 | 19 / 1,877 |
| `app` | 52 / 5,578 | 12 / 894 | 14 / 2,022 |
| `lib`, `theme`, `i18n` (code only; locales are generated) | 26 / 1,917 | 3 / 646 | 17 / 626 |
| shared `api` (top files, `hooks`, `library`, `live`) and `stores` | ~2,770 + 1,913 | 0 | ~ |

Largest pages: detail 5.0k, home 4.0k, music 4.0k, calendar 3.6k (51 files). e2e specs of mine include browse,
context-menu, detail, drawer, grid-stability, help, home, home-settings, layout, livetv, music, navigation,
phone-back, phone-sheets, photos, search, series, engines, slider-mouse, voice-search.

## How it fits together (pointers)

- **Routes** only in `src/app/routes.tsx`; layouts in `app/layouts.tsx` (RootLayout → SetupLayout / RequireSession →
  AppShell | FullScreenLayout). Two dispatching route pages: `/library/:id` (`browse/CollectionFolderPage`: Live TV →
  photos → music → movies/tv tabs → `LibraryGrid`) and `/item/:id` (`detail/MediaItemPage`, by item type). §6.
- **Navigation**: `nav.*` / `useNav()` / `itemDestination(item)` in `app/nav.ts`; never hand-built paths.
- **Back** = browser Back + Escape (`shell/useBackKey.ts`, queues a Back pressed mid-navigation) + the floating Back
  button (absent on drawer destinations, O-39). `useGoBack()` replaces with Home on a deep link. Overlays close on
  Back through `ui/lib/useCloseOnBack.ts` (T-94). History mirror: `shell/historyMirror.ts`, `useAppStack.ts`.
- **Restore on Back**: window scroll (`<ScrollRestoration>`), `useScrollRestore`, row/grid `ui/rows/scrollMemory.ts`,
  focus `shell/useFocusRestore.ts` (`data-focus-key` for exact match), Home `home/entryState.ts`.
- **Input model** (§11): `ui/lib/inputModality.ts` owns `data-pointer` on `<html>`; the single-highlight CSS pattern
  (`:where(:root:not([data-pointer])) .x:focus-visible` + `@media (hover:hover) :where(:root[data-pointer]) .x:hover`)
  is how focus = hover. Spatial nav `app/spatialNav.ts` with `data-focusable`, `-group`, `-trap`, `-enter`, `-default`,
  `-vertical-only`. Pivot scroll `ui/lib/bringIntoView.ts`. Arrival focus + `mayTakeInitialFocus()` in
  `shell/shellFocus.ts`. Overlay opener chain `captureOpeners()` / `restoreFocusToOpeners()`.
- **Menus** (d14, `548bfe2`): one `ContextMenu` (`ui/overlays`) drawn as the web kit's `Menu` (`ui/web/Menu`, point or box; step 10) or the centered
  `DialogPopup` (null). Where: `contextMenuPoint(e)` (right-click → point; keyboard/touch → null) and `menuFrom(el)`
  (PC → the element's box, captured at press; touch → null). Item menu = `buildItemMenu` + `useItemContextMenu` +
  `useMenuAnchor`; actions owned elsewhere go through `itemMenuHandlers.ts`. Music has its own menu
  (`music/menu/`, as upstream).
- **Kit** (`src/ui`, presentational only, no fetching): cards on `CardFrame`; `ItemRow` (virtual, drag-scroll),
  `CardGrid` (virtual, needs `data-grid-scroller` on its scroller); `Dialog`, `DialogPopup`, `ui/web/Confirm` (the only confirm);
  `ui/webLook` (pointer-style buttons) and `ui/prefs` (preference rows) are shared with Settings and sign-in.
  Item → props via `features/common/cardAdapters.ts`; images via `useImageResolver()`.
- **Library kit** `features/common/library` (`LibraryGrid` + `GridSource`) serves browse, music, photos (whole-page
  scroll mode, O-127), box sets, playlists, recordings.
- **Data**: `qk()` keys; `itemKey(id)` shared by every page; mutations through `useItemActions()` + `itemQueryMeta` tags.
- **Scale/colour/type**: px = dp → rem; JS sizes via `dp()`/`useDp()`/`dpCss()`; colours `--c-*`/`--fx-*` only;
  `t-*` classes, `t-line`/`t-trim` (not `t-trimBox`). RTL with logical properties; mirrored bits with
  `:global([dir='rtl'])`, never `:dir()` (guard test). Values in RTL: `<bdi>`, `dir="ltr"`, or `ltrValue()`.
- **Backdrop**: pages request it (`app/backdrop.ts`); every shell page sets or clears it (`tools/page-backdrop.test.ts`, T-121).

## Borders (who uses what of mine; where code crosses)

Layering rule: `src/{lib,ui,api,stores}` and `features/common` sit below every feature. `src/app` is the composition
root (it may mount feature hosts and lazy pages). Others' code under `src/api/*` (playback, seerr, settingsCatalog,
qcPopup, signup, seerrAccess) is below the features too, so importing it is not a reach.

| Agent | Uses most of mine | Notes |
|---|---|---|
| Admin (`features/admin`, `itemEdit`) | `app/nav`, `api/session`, `api/raw`, `lib/useNow`, `lib/bidi`, `theme/scale`, `ui/lib/menuPosition`, `useCloseOnBack`, `common/RefreshDialog`, `common/shoko`, `common/itemKinds`, `i18n/useAdminTexts` | Has its own kit `features/admin/ui` by decision (T-113). |
| Player (`features/playback`, `api/playback`) | `lib/format`, `ui` barrel, `ui/buttons/PlaybackButton`, `stores/preferences`, `stores/playbackChoices`, `common/useItemActions`, `api/itemCache`, `app/shell/useShellLayout` | `ui/lib/useControllerView`, `ui/lib/touchIntent` shared. |
| Settings (`features/settings`, `api/settingsCatalog`) | `ui/prefs/*`, `ui/webLook`, `api/session`, `stores/preferences`, `app/toast`, `app/nav`, `common/pin/SetPinFlow`, `app/shell/QuickConnectIcon` | `stores/preferences.ts` + `prefsSync.ts` depend on `api/settingsCatalog` (downward, fine, but the store's shape is settings' contract). |
| Sign-in/accounts (`setup`, `requests`, `discover`, `common/requests`, `api/signup`…) | `ui` barrel, `ui/webLook`, `ui/web` (LineIcon), `api/session`, `app/nav`, `lib/bidi`, `common/useTranslate`, `common/links`, `common/hoverIntent`, `common/pin/*`, `common/useHeaderOnFirstRow` | `common/requests` lives in my folder but is theirs. |

**Reaches that break "shared code lives below the features"** (found 2026-12-12 with a resolver over every relative import):

Base reaching up into a feature:
1. Done (d16): the item dialogs, their host, `streams.ts`, `playlists.ts` and `useChosenStreams` moved to `common`.
2. `app/shell/NavDrawer.tsx` → `admin/shell/{AdminIcon, AdminSubjectIcon, gate, subjects}`, `help/{HelpIcon, helpTexts}`,
   `settings/SettingsPage` (prefetch). The drawer draws admin and help parts itself.
3. `app/shell/useDrawerItems.ts` → `calendar/api`; `app/startupPrefetch.ts` → `home/model/homeSettings`;
   `app/startup.ts` → `detail/common/mediaReport`, `settings/clientLog` (startup = composition root; acceptable).
4. `app/layouts.tsx` → `discover/searchProvider`, `settings/QcRequestHost`, `music/MusicHost`;
   `app/providers.tsx` → `photos/AppScreensaver` (composition root; acceptable).

Feature reaching sideways into another feature:
5. Mine → others: `detail/*` (4 files) → `discover/DetailDiscover`; `search/SearchPage` → `requests/RequestFromSearch`;
   (gone in pass 3: `help/HelpPage` → `setup/PageLanguageSwitch`, now `ui/inputs`, row 32; `mediaReport` → `settings/debugInfo`
   and `LiveTvError` → `settings/sendAppLogs`, moved to `api` / `common` by the settings developer, db8b76d;
   `photos/AppScreensaver` → `settings/screensaverEvents`, row 16, 74e5486; `photos/ImageOverlay` → `playback/ui/text`,
   now `lib/language`, d17).
6. Mine → mine: `browse/CollectionFolderPage` → `livetv/useLiveTvRoute`, `music/useMusicRoute`, `photos/usePhotoRoute`;
   `browse/FilteredCollectionPage` → `music/service/musicService`; `detail/MediaItemPage` → music/photos route
   helpers; `detail/playlist/PlaylistDetails` → `music/components/MusicQueueMarker`, `music/menu/useMusicContextMenu`.
7. Others → mine: `discover/searchProvider` → `search/searchExtensions` (a
   designed extension point); `common/requests/SetPasswordAction` → `settings/ChangePasswordDialog` (theirs, up-reach).
8. Others → others (not mine, for the lead): `playback/ui/SubtitleStyleSheet` → `settings/{PreferenceList, prefModel,
   useVisibilityContext}` (T-73); `admin/settingsDefaults` → `settings/{prefModel, uiLocales, topics}`.

Shared pieces in my folders that mainly serve others (keep working for them): `ui/webLook`, `ui/prefs`,
`ui/web` (the web kit, moved from `features/admin/ui` 2026-12-14; the admin developer uses it most), `ui/text/QcCodeBoxes`, `ui/inputs/PasswordField`, `app/shell/QuickConnectIcon`,
`i18n/adminTexts.ts` + `useAdminTexts.ts` (admin only), `api/raw`, `api/account`, `api/ownApi`, `api/userImage`,
`lib/cropMath`, `lib/pictureCanvas`, `lib/fileToBase64`, `common/pin`, `common/RefreshDialog`, `common/shoko`.

## Decisions and deviations that bind me

- O-3/T-3..T-9: TV look, px = dp, tokens only, focus = hover, spatial nav, Back button + Escape, long press = right-click + "more".
- d14 / `548bfe2` (DEVIATIONS "A title's menu"): on a PC ⋮ and More drop the small menu from the button,
  right-click opens at the pointer; the centered window only after touch.
- O-39/T-69 Back button only where needed; O-40/T-61/T-70 Settings panel over a lifeless page copy, drawer over the page.
- O-121 Continue watching plays on click (`homeClickToPlay`); libraries open on their items.
- O-127 photo pages keep their interaction (whole-page scroll mode of the grid).
- O-128 one request flow (`common/requests/useRequestFlow`) behind every request button, calendar included.
- O-50/T-79 the wheel moves only the episode strip; T-66 grid scrollers reserve the scrollbar gutter.
- T-103 a focus that did not move is not a selection; T-117 module-level element refs are `WeakRef`s.
- T-121 every shell page sets or clears the backdrop; T-120 web strings per language (`i18n/extra/he.json`).
- T-135 new features behind server switches, off by default; T-140 one commit per feature (the lead commits).
- O-119 Ponytail rules; refactor before features (2026-12-11): same product, less code.
- Pass 3 (2026-12-13, lead's calls): `useEpisodeList` keeps its own pager (BR-8 refetch on Back after playback, and
  pages shared with the start-position search). Title pages ask for people favourites only when a person menu first
  opens (the menu waits for the answer) and for extras only when `SpecialFeatureCount !== 0` (Movie, Series).
  Now Playing's queue is virtual (0cfb6b4): the focused row and row 0 (Back from deep in the list focuses it) are
  kept drawn (`rangeExtractor`); Move up scrolls its whole row into view; `data-queue-index` / `-key` stay. Shared helpers from pass 3: `lib/url.setParam`, `lib/relativeTime.{dayWord,capitalize}`, `ui/lib/useAfter`,
  `ui/lib/documentFullscreen`, `ui/lib/swallowNextClick` (forgotten at the next press; long-press adds 500 ms),
  `common/library/useTabsCollapse`, `common/specialFeatures`, `api/itemCache` / `api/itemFields` (moved from common).

## Pitfalls already paid for

- **Never `npx <package>` for anything not installed in the repo** (lead's rule, 2026-12-13): `npx tsc` and
  `npx prettier` both downloaded and ran a package from the internet that day. Use the repo's own binaries only:
  `node node_modules/typescript/bin/tsc`, `npm run typecheck|test|lint|map`, `npx vitest` / `npx oxlint` /
  `npx tsx` / `npx playwright` (installed here). The repo has no prettier: format by hand.
- Element refs across pages held strongly kept whole pages alive → `WeakRef` (`50d8f80`, `6677f9c`).
- Series page refocusing its own focus made the strip jump to an old episode (`3a2521b`).
- Grid lost keyboard focus when a placeholder card's item loaded (`82a35c3`).
- Page copy behind Settings: 10 px too wide (`398f168`), lost its size (`89bcb0b`), kept focus hooks (`53ffb54`).
- Grid flicker from an appearing scrollbar (`db14d7c`); slider drag stolen by text selection (`4a08905`).
- A ⋮ button hides when the pointer leaves the card: capture the menu box at press (`548bfe2`).
- Startup language call overwrote the person's own choice: latest call wins (`72e5350`).
- Hebrew has a "two" plural form; tests must cover `_two` (`6953609`).
- `:dir()` drops whole selector lists in Chrome 119; `text-box` unsupported in Firefox 128 (guard test).
- Library grid rebuilds cards on column change; the shell's `recoverLostFocus()` covers it (not fixed at source).
- Layout that changes on focus moves the target under a mouse press (focus comes at pointerdown, the click at
  pointerup). Now Playing's queue grew to full height on any focus, so the first press hit another song and a
  right-click opened nothing; it now grows only for keyboard focus (`QueueList.tsx`, `music.spec.ts`, 2026-12-12).
  Gate any "grow on focus" with `lastInput() === 'keyboard'`.
- Measuring: tsx adds a `__name` helper to functions sent through `page.evaluate`; add
  `ctx.addInitScript({ content: 'window.__name = (f) => f' })`. Playwright's mouse click sends a pointer move first
  (that alone wakes the screensaver): test touch-only behaviour with `touchscreen.tap` on a phone context. vitest's
  CSS-module stand-in invents a class for a key the module lacks; check classes in the real browser.
- Edit scripts keep each file's own line endings; normalizing a mixed file shows as a change of a file others edit.

## Reproducing in a headless browser

Every build/test/browser: `node tools/heavy-lock.mjs run "frontend: <what>" -- <command>`, one at a time, headless and
muted (quiet-playwright patch); never wrap it in a shell `timeout` (it killed a run mid-way and skipped its sign-out).
- One spec alone: `npx playwright test e2e/specs/<x>.spec.ts -g "<name>" --project=desktop --output dev/local/<dir>`
  (own output folder: others' runs overwrite `e2e/.output`). Teardown signs the test sessions out.
- Pictures without changing `src/`: patch the served module through a Playwright route, as in
  `dev/local/decisions-2026-12-12-c/tool/capture.ts` (sign-in, scene list, name masking, `heavy-lock` usage). Never
  throw inside a route handler: it ends the script before its sign-out.
- Music: a page load drops the queue (memory only); open Now Playing with `history.pushState` + `popstate` or the
  mini player's link.
- Patches when files carry others' lines or several rows: build each row from HEAD's text with the same edit script
  (`dev/local/build-2026-12-13/row32/gen.py`, `rows-8-17-31/gen.py` for ordered patches), check on a `git archive`
  copy, typecheck each step there (`rows-8-17-31/seq-typecheck.ps1`: Windows `tar.exe`, a node_modules junction
  removed with `[IO.Directory]::Delete` first, `node node_modules/typescript/bin/tsc`).
- Web kit (`dev/local/design-system/web-kit.md`, 12 steps): global `--web-*` tokens and `w-*` classes live in
  `src/theme/web.css`; LineIcon is the only stroke set (WebIcon and SignInIcon are gone). Pixel proof:
  `dev/local/design-system/capture.mjs <folder>` (animations and the caret frozen) then `compare.mjs <before> <after>`;
  run-to-run noise is at most 2 px. Patches in an order: build trees in a temp index (`GIT_INDEX_FILE` in the
  scratchpad, `read-tree`, `apply --cached`, `add -A -- paths`, `write-tree`), then `git diff -M --binary --output`.
- Web kit state (2026-12-14): steps 1-4, 6-10 and 12 are in (step 12 `64c0360`, rows carry their role `5fa2072`, the
  picture picker `3611d5d`); step 5 (tooltips, owner card 33) and step 11 (one row, card 32) wait for the owner.
  The pieces: `ui/web/WebDialog` (every web-page dialog; markers `data-web-dialog*`), `Confirm`, `Menu` + `MenuList`
  (every menu, and a chooser's rows in a dialog), `Popover` (the calendar's panels), `Field`/`TextInput`/`SearchField`/
  `Select`, `CheckBox`/`ChipGroup`, `WebButton`, `LineIcon`; `ui/inputs/Switch` is the one switch. PC versus TV is
  decided where the pop-up opens: `ContextMenu` (point or box → Menu, null → DialogPopup) and `DialogPopup` (reads
  `lastInputWasTouch()` once when it opens; `tv` forces the TV list: slideshow, Live TV guide). `menuRows` in
  `ui/overlays/dialogItems.ts` maps TV rows to kit rows: a SelectedDot leading = a radio, a trailing Switch = a
  checkbox, `selected` = a choice, otherwise an action. Stay TV on purpose: View options panels, the player, the
  slideshow, the guide, sign-in/setup dialogs, TV-look content dialogs (MediaInfo, Refresh, Discover details…).
- Picture checks for dialogs: the crawler (`npx tsx tools/shots/cli.ts --scene a,b --theme PURPLE --viewport
  wide,phone --channel msedge --run <name>`) already opens most dialogs, calendar and Requests ones on test data.
  `--rtl` writes into the same `--run` folder (give each language its own name). Its dev server (5184) and mine stall
  on a warm Vite cache from an earlier start: delete `node_modules/.vite-<port>` before each run.
- Other agents edit the same tree: build a patch's path list from my own files (a token rename can hit their
  uncommitted files; `git diff HEAD -- f | grep '^[-+]'` per file shows whose lines are in it), never from
  `git diff --name-only` alone.
- Patch bytes: write with `git diff --binary --output=<file>` (new files: `git diff --no-index --binary --output=…`,
  header fixed in Python with `open(…, 'rb')`/`'wb'`). Never pipe a diff through Python text stdin/stdout or
  PowerShell `>`: on Windows both re-encode UTF-8 (cp1252), so "·" and "…" became mojibake in the gallery patch
  (2026-12-14). Check with `grep -c 'Â\|â€' file` = 0 before sending. Python text-mode writes also turn LF into CRLF.

## Open items (recorded, not started)

Owner's answers (2026-12-12): d20 built (admin entries and Delete under a line), d17 built (`lib/language.ts`,
`lib/relativeTime.ts`, one `itemTitle`), d16 built (item 1), d15 built (item 2) after a retake of its pictures, d18 not
now, d19 only with the next server change after security's look.

1. Done (d16): the item-dialog cluster lives in `common`; the menu's three dialog entries open it by default.
2. Done (d15, owner yes): people cards, the music pages' More and song dots, and Now Playing's queue drop the small
   menu on a PC like title cards (`menuFrom(button)`; right-click `contextMenuPoint(e) ?? menuFrom(el)`). The sign-in
   user circles and saved servers are the sign-in developer's.
3. Done (d17, pass 3 row 10): `lib/relativeTime.ts` with one `dayWord`; the calendar and the admin use it.
4. Seerr query encoder duplicated: `src/api/seerr/client.ts:64-66` and `server/seerrAccess/seerrClient.ts:48`
   (server code: security review before any change).
5. Done (d17): one `languageName` (`lib/language.ts`), one `itemTitle` (`common/itemText.ts`). The ARCHITECTURE §12
   line about three isolate helpers is stale (`settings/leaveQuickConnect.isolateIn` is the one left).
6. Sideways reaches listed above (items 2, 5, 6 of the reach list).
7. Removing the focused song from the Now Playing queue leaves focus on the page body (as before virtualization);
   it could move to the next row.
8. Album extras still always ask (`music/AlbumPage`); the `SpecialFeatureCount` gate covers Movie and Series only.
9. `detail/common/ExtrasRow` keeps `useSession()?.user.id`: it has no `useApi()`, and `''` would enter a grid request.
