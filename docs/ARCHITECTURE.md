# Architecture

How Wholphin Web is put together: the moving parts, where each one lives, and the conventions the code follows. Paths are relative to the repository root. Differences from the TV app are in [DEVIATIONS.md](DEVIATIONS.md), commands in [TOOLING.md](TOOLING.md), and what works today in [STATUS.md](STATUS.md). The longer page this one replaced, with the history of each part, is [history/ARCHITECTURE-2026-12-14.md](history/ARCHITECTURE-2026-12-14.md).

## Overview

Wholphin Web is an unofficial web port of Wholphin, the Android TV client for Jellyfin: the same screens, colours and features, for mouse, keyboard and touch, on screens from phones to ultrawide. People see it as **Livyafin**: `APP_NAME` in `src/lib/buildInfo.ts` is what the interface shows and the client name Jellyfin is told (`CLIENT_NAME` in `src/api/session.ts`). Storage keys (`wholphin.…`) and the settings client name (`SETTINGS_CLIENT`, `Wholphin Web`) keep the old name, so nobody loses a sign-in or a setting. It is a single-page React app. The browser calls Jellyfin **directly** (Jellyfin allows cross-origin requests) for the API, images, video and audio. Seerr and the app's own `/wh-api/…` routes are reached only through the app's own server, on the same origin (`server/`, described with the production server). "Upstream" means the Android TV app; `W/` is its Kotlin source folder.

### Stack

| Piece | Used for | Why |
|---|---|---|
| Vite 8 | dev server and build | simple config; its proxy stands in for the production server in development |
| React 19, TypeScript 7 (strict, `erasableSyntaxOnly`) | all UI | no `enum`, no parameter properties |
| React Router 8 (`createBrowserRouter`) | URLs, layouts, lazy pages, window scroll restore | one route table maps every upstream screen |
| TanStack Query 5 | every server read | per-user keys, narrow invalidation |
| TanStack Virtual | rows, grids, long lists | only visible cards are in the page |
| Zustand 5 | small global stores | little code, usable outside React |
| `@jellyfin/sdk` | typed Jellyfin client (axios) | official, every endpoint |
| i18next, react-i18next | strings | plurals, lazy locales |
| CSS Modules + generated CSS variables | styling | exact upstream values: no UI kit, Tailwind or CSS-in-JS |

Tests use Vitest and Playwright (see Testing); playback libraries (hls.js, jassub, libpgs, the bundled `eac3-web-player`) and the server stack (Hono) belong to their own sections. `vendor/rvfc-polyfill` replaces a GPL-3.0 dependency of jassub through `overrides` in `package.json` ([T-32](history/DECISIONS.md)). Versions are in `package.json`; the stack decision is [T-1](history/DECISIONS.md). License GPL-2.0-only, as upstream.

### Folders beyond the table in CLAUDE.md

The folder table and conventions are in [CLAUDE.md](../CLAUDE.md); [CODE-MAP.md](CODE-MAP.md) (written by `npm run map`, not in git) names the file behind everything a person sees. Additions:

| Path | Holds |
|---|---|
| `index.html`, `public/browser-check.js`, `src/main.tsx` | the page, the "browser too old" test, the entry (Startup) |
| `src/app/shell/` | the shell's parts: drawer, backdrop, Back, focus plumbing, history mirror, the page copy behind Settings |
| `src/api/library/`, `src/api/playback/`, `src/api/settingsCatalog/`, `src/api/live/` | library paging and grid state; the browser's playback models; the settings layers; Jellyfin's live socket |
| `src/ui/web/`, `src/ui/webLook/`, `src/ui/prefs/` | the web kit (see The UI kits); the Calendar's and Request content's own stylesheet (their colours, the states of their own controls, the direction rule for server titles); the preference rows (switch, slider, choice, click) |
| `src/features/common/library/`, `common/requests/`, `common/pin/`, `common/account/` | the library view shared by browse, music and photos; the one request flow; the PIN model and pad; the account dialogs |
| `src/lib/library/` | pure library models: sort, filter, view options, column counts, saved display settings |
| `vendor/`, `e2e/`, `android/` | local package stand-ins; the end-to-end suite; the phone app (not part of the web build) |

**The layer rule** is a test: `tools/layers.test.ts` fails when `src/api`, `src/lib`, `src/ui` or `src/stores` imports a feature, or a feature reaches into another feature other than through `features/common` or `src/app`; today's exceptions are listed there with their reasons.

## App shell and routing

### Startup

`index.html` loads `public/browser-check.js` as a plain script file (the production Content-Security-Policy allows no inline script) before the module. Written in old JavaScript, it tests relative colour syntax, `color-mix()`, `String.prototype.isWellFormed`, `Array.prototype.findLast` and regexp lookbehind; when one is missing it sets `data-unsupported` on `<html>` and draws a plain-English notice (translation has not loaded). `index.html` also preloads `/config.json` and the icon font.

`startApp()` (`src/app/startup.ts`) returns a promise that never resolves when `data-unsupported` is set, so React never renders. Otherwise, in order:

1. `captureQuickConnectTap()` takes a one-tap Quick Connect link's number and code out of the address before anything can log it.
2. `initScale()`; `bindPrefsToSession()` and `bindPrefsSync()` (Preferences); `installClientLog()` (the Debug page's log, `src/features/common/clientLog.ts`: last 500 lines, credentials redacted); `bindPreferenceEffects()`.
3. `initSpatialNav()`, `setItemMenuHandlers({ clearTrackChoices, sendMediaInfoLog })`, `installModalityTracking()`.
4. `installStartupPrefetch()`, `installSnapshotSaving()`, `installRefreshOnReturn()`, `installLiveUpdates()`, `installLiveConnection()`.
5. `initSession()` is started and not awaited; `await initI18n(getPref('userInterfaceLanguage'))` loads the language meanwhile.

`src/main.tsx` then renders `<App />`: `Providers` (`src/app/providers.tsx`: i18next provider, error boundary, `QueryClientProvider`, and the app-wide `<AppScreensaver />`) around the `RouterProvider`. `RootLayout` shows `LoadingScreen` until the session store's `status` is `'ready'`.

### Session restore

`initSession()` (`src/api/session.ts`, port of `handleAppStart` and `restoreLastSession`):

1. Installs the 401 interceptor and loads `/config.json` (`loadAppConfig()`, `src/api/config.ts`, `cache: 'no-cache'`). A missing or invalid file means multi-server mode.
2. With "sign in automatically" on and a stored, unprotected user with a token, it sends that user's `GET /Users/Me` at once (`earlyCurrentUser()`), lets `onSessionCandidate` listeners send first requests early (`src/app/startupPrefetch.ts`), and, when a snapshot of the last Home exists (`src/api/sessionSnapshot.ts`), shows that session at once while the checks run.
3. Checks the preset server when `serverUrl` is set (`/System/Info/Public`; a saved copy serves when the check fails), picks it or the most recent server as `selectedServerId`, and calls `changeUser()` for the most recent user under the same conditions.
4. A 401 or 403 sets `signedOut` (the sign-in page names the person); a timeout keeps the sign-in and sets `startupStalled`, and `LoadingScreen` offers `retryStartup()` and `giveUpStartup()` (go to the user list, sign-ins kept). Every other end sets `status: 'ready'`.

### Routes

Routes are declared only in `src/app/routes.tsx`; its header comment maps every upstream `Destination` to a URL and is the full list. Every page is lazy: `page(() => import(...))` turns a module's default export into a lazy route component (route pages are the only default exports). Groups:

| Group | Paths | Layout |
|---|---|---|
| Sign-in, no session needed | `/setup/servers`, `/setup/users`, `/setup/login`, `/signup`, `/signup/finish`, `/reset`, `/help`, `/help/:guideId` | `SetupLayout` |
| Drawer pages | `/`, `/home/row/:rowId`, `/search`, `/favorites`, `/item/:itemId`, `/item/:itemId/edit`, `/series/:itemId`, `/library/:itemId`, `/library/:itemId/filtered`, `/grid`, `/recordings/:itemId`, `/livetv`, `/discover…`, `/calendar`, `/requests`, `/quick-connect`, `/admin/…` (behind `RequireAdmin`) | `AppShell` |
| Full screen | `/home/settings`, `/settings…`, `/play/:itemId`, `/play/list/:itemId`, `/now-playing`, `/slideshow/:parentId`, `/license`; `/debug` (no session needed) | `FullScreenLayout` |

Development builds add `/dev/login` and `/dev/plugin-host`; `*` is `NotFoundPage`. Upstream's `UpdateApp` has no web route. `/grid` takes its request as navigation state (`ItemGridState`), not in the URL.

### Layouts and the auth guard (`src/app/layouts.tsx`)

- `RootLayout` wraps every route: the loading screen until `status` is `'ready'`, `<ScrollRestoration>`, toasts, focus restore on Back and the history mirror. `AppShell` and the signed-in `FullScreenLayout` sit inside `RequireSession`.
- `RequireSession` sends a signed-out visitor to `/setup/users` or `/setup/servers` and keeps the requested address (path, query and fragment) in `?next=`; after a deliberate switch of user from the drawer (`leftUserDeliberately()`) the next session starts at Home. Signed in, it mounts `DiscoverDrawerFlag` (Seerr binding, the drawer's Discover entry, the search page's Seerr provider), `MusicHost` and `QcRequestHost` for every route below, and drops the page copy behind Settings when it unmounts (`dropPageSnapshot()`).
- `FullScreenLayout` clears the backdrop on entry (upstream `DestinationContent.kt`) but still draws the backdrop layer, and shows a floating Back button that a page hides with `useHideBackButton()`. On a Settings route (`isPanelPath()`) it renders `PageUnderlay`, never shows its own Back button, and turns the page fade off. `SettingsLayout.tsx` tests the same path pattern again for its own `visiting` flag.

### One route, several pages

Upstream sends many item kinds to one destination; the web decides in two route pages with pure functions, so the route page and the feature page share one cache entry (`itemKey`).

- **`/library/:itemId`** (`src/features/browse/CollectionFolderPage.tsx`): `useLiveTvRoute()` first (the Live TV library or a recording folder; it waits for the drawer's library list), then `photoPageFor(folder, 'library')`, then `musicPageFor(folder)`, then the movie and TV tab pages by collection type, else the generic `LibraryGrid`.
- **`/item/:itemId`** (`src/features/detail/MediaItemPage.tsx`): `musicPageFor()` and `photoPageFor()` first, then by type: films, videos, trailers and recordings to `MovieDetails`; `Episode`, `Series`, `BoxSet`, `Playlist`, `Person` to their pages; `Season` redirects to the series overview; library and folder types redirect to `/library/<id>`; channels and programs redirect to what a card click does (play the channel); anything else shows an "unsupported" notice.
- **`/library/:itemId/filtered`** (`FilteredCollectionPage.tsx`): a genre or studio; a music library's genre shows that genre's albums (recursive, square covers).

These imports from one feature into another are the listed exceptions of `tools/layers.test.ts`.

### Navigation helpers (`src/app/nav.ts`)

- `nav.*` builds a typed path for every route (`nav.item(id)`, `nav.series(id, { season, episode })`, `nav.play(id, { t, transcode, shuffle })`, `nav.admin.user(id)`…). `withQuery()` drops empty, `false` and `null` values and writes `true` as `1`.
- `useNav()` returns the same names as navigating actions (all but the `admin` group), plus `to`, `replace`, `back`, `openGrid(state)` and `openItem(item)`.
- `itemDestination(item)` ports `BaseItem.destination()`: extras and trailers play, episodes and seasons open the series overview, a channel or program plays the channel, a song opens its album, library folders open `/library/<id>`, everything else `/item/<id>`.

### Back

- **Browser Back** is ordinary history. `useCloseOnBack()` (Input) lets it close the topmost overlay first where `CloseWatcher` exists.
- **Escape**, `GoBack` and `XF86Back` go through `useBackKey()` (`src/app/shell/useBackKey.ts`, on `window`, bubble phase, so a page that calls `preventDefault()` wins). It ignores the key while typing or while a dialog, menu, list box or non-shell focus trap is open, gives the shell's `intercept` first say (close the phone sheet or "More"; on Home move between page and drawer), then calls `useGoBack()`. A Back pressed while a navigation is under way, or after the router moved but before React shows the new page, is queued with the `location.key` it belongs to and handled on that page.
- `useGoBack()` pops one entry; on the tab's first entry (a deep link) it replaces it with Home instead of leaving the app.
- **The in-app Back button** (`src/app/shell/BackButton.tsx`, [O-12](history/DECISIONS.md), [O-39](history/DECISIONS.md)) is shown by `AppShell` unless `isDrawerDestination()` (`src/app/shell/drawerItems.ts`) says the drawer leads to the page: Home, Search, Favorites, Discover, Calendar, Requests, Quick Connect, Live TV, a library or recording folder, and the admin subjects' own pages. Before the libraries load, the path's shape decides.
- Pages with upstream Back rules of their own: the player, Home customization (a router `useBlocker` with an inner back stack and a Save dialog), and the TV guide (Escape jumps to the row's first program, then to the top).

### The history mirror

`src/app/shell/historyMirror.ts` and `useAppStack.ts` keep a copy of upstream's back stack on top of browser history (`sessionStorage`, `wholphin.shell.stack.v1`). The drawer uses it for the selection highlight (`selectionForStack`), for drawer navigation that leaves the stack as [Home, X] (`planDrawerNav`) and for Home that goes back to the existing Home entry (`planGoHome`). Each drawer navigation carries a fresh `drawerVisit` in its location state, and `AppShell` keys the routed page by it, so choosing the current page's own entry builds a new page. After a sign-in, `backThenReplace()` removes the sign-in screens from behind Home.

### Scroll and focus restore on Back

| What | Mechanism | Where |
|---|---|---|
| Window scroll | `<ScrollRestoration getKey={(l) => l.key}>` | `RootLayout` |
| Inner scroll containers | `useScrollRestore(key)`, per history entry, re-applied for about 2 s so virtual lists can restore after their data | `src/app/useScrollRestore.ts` (`wholphin.scroll.v1`) |
| Kit rows and grids | their own offsets | `src/ui/rows/scrollMemory.ts` (`wholphin.rowScroll.v1`) |
| The focused element | `useFocusRestore()` records it per entry and refocuses it on Back or Forward, retrying 2.5 s or until the user acts; exact match by `data-focus-key`, else by link and position; only on the same path; nothing inside `data-no-focus-restore` | `src/app/shell/useFocusRestore.ts` (`wholphin.focus.v1`) |
| Home's focused row and column | per-entry state | `src/features/home/entryState.ts` (`wholphin.entry.v2`) |
| Library grids | each page is a cached query: a new navigation refetches, Back reuses; the grid is keyed by the visit (`useVisitKey()`: a replace keeps the key it replaces) | `src/api/library/visit.ts`, `LibraryGrid.tsx` |
| TV guide; Settings | scroll and cell; last focused row; in memory per entry | `GuideGrid.tsx`; `SettingsLayout.tsx` |

The session tables are `sessionTable()` (`src/lib/sessionTable.ts`): rows kept in memory and written to `sessionStorage` only on `pagehide` or when the tab is hidden.

### AppShell and the nav drawer (`src/app/AppShell.tsx`, `src/app/shell/`)

- **Drawer** (`NavDrawer.tsx`, `drawerItems.ts`, `useDrawerItems.ts`; port of `NavDrawer.kt` and `NavDrawerService`): profile, Now Playing while a music queue exists, Search, Home, the pinned entries (libraries, recording folders, Favorites, and Discover, Calendar and Requests where available), a "More" section for unpinned entries, and at the bottom Admin (administrators), Quick Connect, Help and Settings. Pins are per user (`navPins.ts`, edited in `NavDrawerPinsDialog`).
- **Rail or sheet.** On wide windows a 64dp rail that opens to 224dp on hover (150 ms intent, 80 ms to close), keyboard focus or tap; the open rail lies over the page on a panel that fades out past its edge, and neither the page nor the backdrop moves or darkens. Below 600 CSS px (`COMPACT_MAX_WIDTH`) it is an overlay sheet opened from a top bar. The rail keeps the size it has at automatic scale 1 on every width (`--shell-k`, set by `src/theme/scale.ts`).
- **Flags and layout.** Other features switch entries through `shellFlags.ts` (`setDiscoverEnabled()`, `setNowPlaying()`); `shellMounted` tells UI beside the drawer (the mini player) to hide on full-screen routes. The drawer publishes `--shell-rail-width`, `--shell-rail-open-width`, `--shell-spring` and `--shell-spring-ms`; `Clock.tsx` sits at the top end; `useShellLayout.ts` publishes the room pages leave for the clock and Back button.
- **Keys.** The page area is a focus trap (`data-shell-trap`); Left from the page's start edge enters the drawer and Right returns, mirrored in RTL, through the shell's own listener and `setBeamEdge()`. While the rail is open the drawer fetches the Settings chunk, and the Settings entry leaves it open until the shell unmounts, because the panel opens out of it.
- **Page fade.** `usePageFade(ref, enabled)` fades each new page in from 0.55 opacity over 300 ms (upstream cross-fades for 700 ms; the web cannot keep the old page). Settings routes pass `enabled` false; `skipNextPageFade()` skips the arrival back from under Settings.

### The backdrop contract (`src/app/backdrop.ts`)

Pages never draw the big background picture; they request it: `submitBackdrop(item)` when an item gains focus or hover or a detail page opens, `submitBackdropUrl(key, url)` for things that are not Jellyfin items (Seerr), `clearBackdrop()` for none. Every page under `AppShell` must do one of them, so the previous page's picture never stays: `tools/page-backdrop.test.ts` follows each route page's feature imports and fails otherwise ([T-121](history/DECISIONS.md)).

`src/app/shell/backdropService.ts` (port of `BackdropService.kt`) does the rest: a new image blanks at once, waits 500 ms, extracts colours (dynamic style), and publishes only if no newer request replaced it; `Backdrop.tsx` draws the colour wash and the image in the top-end 70 % box, with the top scrim and alpha masks, and reports `aria-busy` while waiting. `usePageBackdrop()` lets a page show its own result (Now Playing cycles its artists' backdrops). Colours come from a port of Android's Palette (`palette.ts`, `backdropColors.ts`, `extractColors.ts`), taken from the stored image (`backdropColorSourceFor()`), downscaled with Skia's nearest-neighbour arithmetic (`nearestColumns`, `nearestRows`, `scaleNearest`), and cached for 50 URLs as upstream.

### Settings over the page (`src/app/shell/pageSnapshot.ts`)

Settings is a full-screen route drawn as a panel, with the page it was opened from still visible beside it ([O-40](history/DECISIONS.md), [T-61](history/DECISIONS.md)). The shell page unmounts when Settings opens, so what stays is a lifeless copy of its DOM, one at a time:

- **Taking it.** A layout-effect cleanup in `AppShell` calls `capturePageSnapshot(shell, path, owner)` when the next address is a Settings route. The clone loses media and embedded elements, `id` (except on SVG), `for`, `autofocus`, `tabindex`, and every `data-*` attribute no stylesheet selects on (always `data-focusable`, `data-focus-trap`, `data-shell`, `data-page-root`). The drawer in it rests closed; images load eagerly, form values and canvases are copied, scroll offsets, the shell's width and the scale are recorded, the owner is the user key (`pageOwner()`), and `keepBackdrop()` remembers the published backdrop.
- **Showing it.** `PageUnderlay` (fixed, `inert`, `aria-hidden`) mounts it with `mountPageSnapshot()` only for the same user. It keeps its size on screen across a window resize or a scale change by zooming the copy (`fit()`); its stylesheet stops animations and paints the ground.
- **Returning.** `returnFromPanel(path, owner)`: on the copied page, `resumeBackdrop()` republishes the backdrop with no wait, the copy covers the mounting page for 150 ms and fades out over 200 ms, and `AppShell` skips the page fade (no cover with reduced motion); any other arrival discards it (`forgetBackdrop()`). For 2 s after a resume a request for the same image is answered at once and drawn without its fade (`isResumedBackdrop()`).

### Setup flow (`src/features/setup/`)

- **Server list** (`ServerListPage.tsx`, `AddServerDialog.tsx`): server circles with live probes (`useServerProbes.ts`) and the version check of `src/lib/serverVersion.ts` (`SUPPORTED`, `NOT_SUPPORTED`, `UNKNOWN`; upstream's "not supported in future" tier is not used). Never shown in preset mode.
- **Sign-in screen** (`UserListPage.tsx` → `SwitchUserScreen.tsx`): `/setup/users` and `/setup/login` render the same component, so the password panel, PIN pad and Quick Connect open over a list that stays mounted, each on its own history entry (`useSignInRoute.ts`). `?next=` survives every step (`safeNext()` in `setupHelpers.ts` accepts only same-app paths outside `/setup`).
- **A press on a person** (`useSignInPress.ts`): a saved session opens at once; a PIN asks for the PIN; a person the server lists without a password (`hasNoPassword()`: `HasPassword` exactly `false`), or whose last sign-in here worked with an empty one (`SavedUser.emptyPassword`, for Jellyfin 12), is signed in with the empty password ([O-41](history/DECISIONS.md)); anyone else gets the password panel. Upstream always asks.
- **PIN** (`src/features/common/pin/`: `PinEntry.tsx`, `SetPinFlow.tsx`, `usePinInput.ts`, `pin.ts`): one model for the sign-in screen and Settings; arrows and digits, at least 4 keys.

### Home (`src/features/home/`)

- **Row list** (`model/homeSettings.ts`, port of `HomeSettingsService.kt`): the chosen source per user (local, server profile, the optional Wholphin server plugin, Jellyfin web's home sections, default); the plugin is probed with `GET /wholphin/public`, which a server without it answers 404.
- **Rows** (`data/useHomeData.ts`, `rowFetchers.ts`): one query per row, rendered as each arrives, at most 12 loading at once (upstream `Semaphore(4)`; the web's round trips cost more). A 404 hides a row; other errors show an error row.
- **Header** (`src/features/common/HomeHeader.tsx`, `useHomeFocus.ts`, shared with the Recommended tabs): follows keyboard focus at once, the mouse after the hover intent, a tap at once, and submits the backdrop. The overview's line count is measured into `--lines` ([O-42](history/DECISIONS.md)).
- `MoreHomeRowPage` is the paged "View more" grid; `HomeSettingsPage.tsx` and `settings/` are the row editor with live preview and Save dialog (local, server, or discard).

## Input and focus

The TV has one input and one focused element; a browser has keyboard, mouse, pen and touch at once. One tracker says which input is in charge, and the rest builds on it.

### The input-modality tracker (`src/ui/lib/inputModality.ts`)

`installInputModality()`, installed once by `installModalityTracking()` (`src/app/shell/shellFocus.ts`, which adds the shell's own bookkeeping), keeps:

1. **Who owns the highlight:** `data-pointer` on `<html>`. A real mouse or pen movement (the cursor moved; a motionless first event in the first second does not count) sets it, any key but a lone modifier removes it, touch never sets it. `pointerHighlight()` reads it.
2. **The last input:** `lastInput()` (`'keyboard'` or `'pointer'`; Ctrl, Alt and Cmd shortcuts do not count), `lastPointerType()`, `lastInputWasTouch()`, and `noInputYet()` (no press since load), which code that may move the page by itself checks.
3. **The opener:** `interactionOrigin()`, the element of the last press. Safari does not focus buttons on click, so overlays need it to know where focus goes back.

It also turns the Menu key and Shift+F10 into a `contextmenu` on the focused element in every engine (WebKit does not, Mac keyboards lack the key) and drops a native one from the same press; gives a pressed control focus where Safari does not (**press focus**); and, while the keyboard owns the highlight, marks the focused element `data-focus-held` from a press until its click (or 400 ms after a touch release, `TAP_CLICK_MS`), so expanding buttons do not shrink under the pointer (**press hold**).

### One highlight at a time

The TV's "focused" look is drawn for keyboard focus and for hover, never both. Every component's CSS follows this pattern; focus never moves on hover, so Tab, arrows and screen readers continue from the real focus:

```css
:where(:root:not([data-pointer])) .x:focus-visible { /* focused look */ }
@media (hover: hover) {
  :where(:root[data-pointer]) .x:hover { /* the same look */ }
}
```

### Spatial navigation (`src/app/spatialNav.ts`)

The remote's D-pad for keyboards: one `keydown` listener on `window`, bubble phase, so a component's own handler runs first and may `preventDefault()`. The markup contract is in the file's header:

| Attribute | Meaning |
|---|---|
| `data-focusable` | reachable by arrows (must also be a button, link or have `tabIndex`) |
| `data-focus-group` | candidates in the nearest group are tried first; groups nest |
| `data-focus-trap` | focus never leaves it (dialogs, menus, the shell's page area); the last trap wins |
| `data-focus-default` | where focus starts when nothing is focused |
| `data-focus-vertical-only` | reached from outside only by Up or Down, as a last resort (the floating Back button) |
| `data-focus-enter` | entry rule of a container: `restore`, `last`, `tabs`, `current` |
| `data-focus-up/-down/-left/-right="key"` | explicit link to `[data-focus-key="key"]`; supported, set by no component today |

The next element has the lowest score: distance along the arrow plus twice the sideways gap (`CROSS_AXIS_WEIGHT`), with a tiny alignment tie-break; for Left and Right a candidate in the current element's beam always wins. Inert, `aria-hidden`, disabled and invisible elements are skipped. Arrows are ignored while typing (`isTextEntry()`, `src/ui/lib/focus.ts`) or with a modifier; Enter and Space activate focusables that are not native buttons or links. Pointer movement never moves focus. Other entry points: `focusFirst(scope, scroll)` (top-start, mirrored in RTL), `focusInto(container, dir)`, `moveFocus(dir)`, and `setBeamEdge(fn)`, through which `AppShell` claims Left toward the rail. A one-line field hands its arrows on with `fieldArrowExit()` (`src/ui/lib/fieldArrowExit.ts`). **Pivot scrolling.** After each move `bringIntoView(el)` (`src/ui/lib/bringIntoView.ts`) scrolls every scrollable ancestor so the element's leading edge sits 30 % into the view (`PIVOT_PARENT_FRACTION`), as Compose on TV does; smooth unless reduced motion. `data-focus-scroll-anchor` brings a whole container (detail headers) instead, `data-focus-scroll="none"` pins a sticky header, `data-focus-scroll="nearest"` is supported but unused.

### Arrival focus (`src/app/shell/shellFocus.ts`)

- Upstream pages focus their first card on opening; here that must not fight the user. After a keyboard choice in the drawer, `focusPageWhenReady()` focuses the page's first element, retrying 2 s; with nothing focusable it parks focus on `<main>`. That focus is a placeholder (**arrival focus**) the page may replace. A small state (`'pending'`, then `'landing'`) swallows the toward-page key until the new page shows (at most 10 s, `PENDING_KEYS_MAX_MS`). A page that focuses its first element when data arrives asks `mayTakeInitialFocus()` first.
- An arrow with nothing focused (`focusFromNowhere()`) returns to the page's last or first element; a page with nothing to focus lets only the toward-drawer arrow out, and Down into the music mini player once the page has settled (`pageSettled()`: some text, no `aria-busy`). `leaveBarToPage()` is the way back up.
- Areas with their own rules, as tested pure functions: the Live TV tabs (`tabArrival.ts`), the Discover grid (`gridArrival.ts`), the "View more" grid after reload or Back (`pickVisibleCell.ts`, `restoredFocus.ts`, using `noInputYet()`), the License and Debug pages (`fullPageFocus.ts`).

### Overlays: focus out and back

- `captureOpener()` takes the opener (explicit, else the focused element, else a press under 2 s old); `captureOpeners()` adds the openers of the overlay it sits in (`registerOverlay()`), so a dialog opened from a menu entry returns to what opened the menu. `restoreFocusToOpeners()` focuses the nearest one still in the document; when all are gone, the shell's handler (`setOpenersGoneHandler()`, installed by `useFocusRestore()`) runs `recoverLostFocus()`. `Dialog` and the anchored overlays use this chain; the player's `PlayerSheet` still uses the single `captureOpener()` / `restoreFocus()` pair. `holdFocusLook(opener)` keeps the opener's focused look (`data-focus-held`) behind an open overlay; `keepFocusThroughPress()` stops the press that closed an overlay from moving focus again; `focusFromScript()` asks Firefox to show the ring.
- **Focus lost without a navigation** (`recoverLostFocus()`, `useFocusRestore.ts`): grids rebuild their cards when the column count changes, so after a `resize` the shell puts focus back on the same item, else (1 s after the last resize) on the page's last or first element, scrolling only when the keyboard acted last.
- Four module variables that remember elements across pages hold them as `WeakRef` (`lastContentFocus`, `leftToNothing`, Home's `lastFocused`, the tracker's `origin`; [T-117](history/DECISIONS.md)); a new one must too.

### Context menus, hover intent, Back on overlays

- **Menus on a PC versus touch** (CLAUDE.md, "PC versus TV"). Right-click opens the item menu at the pointer (`contextMenuPoint(e)`, `src/ui/lib/contextMenu.ts`); the "more" button and the Menu key drop it from the element (`menuFrom(el)`); after a finger, `null` opens the centred TV list. `ContextMenu` (`src/ui/overlays/ContextMenu.tsx`) draws the web kit's `Menu` for a point or box and `DialogPopup` for `null`; `useMenuAnchor()` (`src/features/common/useMenuAnchor.ts`) wires this into cards.
- **Touch long press** (`useLongPress`, `src/ui/lib/useLongPress.ts`): iOS sends no `contextmenu` for touch, so 500 ms without moving 10 CSS px opens the menu; the release's click is swallowed (`swallowNextClick`), and Android's own second `contextmenu` is ignored.
- **Hover intent** (`useHoverIntent`, `src/features/common/hoverIntent.ts`): where hover drives something costly (Home's header, a grid's details pane, the episode strip) the mouse must rest 250 ms; focus and taps stay immediate. `isFocusReturn()` ignores focus that only came back to where it left ([T-103](history/DECISIONS.md)).
- **Back closes the topmost overlay** (`useCloseOnBack(open, close)`, `src/ui/lib/useCloseOnBack.ts`, [T-94](history/DECISIONS.md)): menus, dialogs, the phone drawer and player sheets register a `CloseWatcher`, so browser Back (Android's too) closes the top one without touching history. Without `CloseWatcher` (Safari, Firefox) nothing changes.

## The UI kits (`src/ui/`)

Two kits live in `src/ui/`, and a page draws with one of them:

- **The TV kit** (`src/ui/` outside `web/`): the ported tv-material pieces, for the pages that keep the TV app's look: Home, browsing and detail pages, search, Discover, the player, Live TV, music, photos and the drawer. Most of it is re-exported from `src/ui/index.ts`; `ui/prefs/` (Settings' preference rows and the view options dialogs) and the sign-in form pieces are imported by path.
- **The web kit** (`src/ui/web/`, imported by path): the one web look the owner approved, grown out of the admin panel's design. Web-look pages draw with it: sign-in and setup, the dialogs and pages around Settings (string input, About, License, theme and languages, Debug, Quick Connect), the account and PIN dialogs, the item editor, the release calendar, Request content and the admin panel. Its colours, text sizes and pop-up surface are global (`src/theme/web.css`, under Tokens). `/dev/gallery` shows both kits in every state ([TOOLING.md](TOOLING.md)).

The TV kit:

| Family | Pieces |
|---|---|
| Icons | `FaIcon`, `MaterialIcon`, `DrawableIcon` (upstream vector drawables), `AppLogo` |
| Buttons | `Button`, `TextButton`, `IconButton`, `ExpandableButton`, `PlayButtons`, `PlaybackButton` |
| Cards | `CardFrame` (focus scale, ring, actions) and the card kinds built on it (`GridCard`, `PosterCard`, `BannerCard`, `PersonCard`, `GenreCard`, `ChapterCard`, `DiscoverItemCard`, `UserCircleCard`…), `WatchedBadge`, `AvailabilityBadge`, `Pill`, `ProgressBar` |
| Rows and grids | `ItemRow` (virtual row: wheel, touch, hover arrows, mouse drag), `CardGrid` (virtual reflowing grid), `AlphabetPicker`, `LoadingRow` |
| Feedback | `CircularProgress`, `LoadingPage`, `ErrorMessage` (loading states carry `aria-busy`) |
| Overlays | `Dialog` (portal, focus trap and return; a bottom sheet below 600 px unless `phoneSheet` is false), `DialogPopup` (the TV's 440dp list), `ContextMenu`, `ListItem`, `SwitchItem`, `SelectedDot` |
| Inputs | `TextField`, `SearchField`, `Slider`, `CropView` with `useCropPicture`; the sign-in form pieces, built from the web kit: `PasswordField`, `FormBanner` (the problem line above a form), `PageLanguageSwitch` (a chip group) |
| Text | `TabRow`, `QuickDetails`, `TitleOrLogo`, `OverviewText`, `StreamChip`, `MarqueeText`, ratings |
| Helpers (`ui/lib/`) | the tracker and focus tools above, `useAnchoredOverlay`, `dragScroll`, `wheelScroll`, `touchIntent`, `tabScroll`, `menuPosition`, `observeResize` (every resize observer, jsdom-safe), `useKeyboardInset`, `useAfter`, `swallowNextClick`, `documentFullscreen`, `useFilePicker`, grid math |

The web kit:

| Family | Pieces |
|---|---|
| Buttons and icons | `WebButton` (default, primary, danger, outline and quiet text kinds; 40 px, or 32 or 48; a spinner while loading; a router link with `to`), `LineIcon` (the app's one stroke icon set, glyphs in `glyphs.tsx`), `HelpMark` |
| Dialogs | `WebDialog` (the frame: title at the start, × at the end, quiet Cancel then the action; a bottom sheet on a phone; markers `data-web-dialog`, `data-web-dialog-buttons`, `data-web-dialog-close`), `Confirm`, `DialogButtons`, `DialogForm.module.css` |
| Menus and pop-ups | `Menu` and its rows alone as `MenuList`, `RowMenu` (a row's ⋮ and right-click menu), `Popover`, `TipLayer` (the one tooltip, mounted once in `RootLayout`) |
| Fields | `Field` and `FieldError` (label, control, help or problem; ids and `aria-*` wiring), `TextInput`, `SearchField`, `NumberField`, `TimeField`, `Select` |
| Choices | `CheckBox`, `CheckInput`, `CheckList`, `RadioList`, `Chip`, `ChipGroup` (a radiogroup when given options), `RemovableChip` |
| Rows | `FormRow` (the only row: link, whole-row button, Saved note, restart mark) with `SwitchRow`; the Settings rows in `src/ui/prefs` draw it, and a choice row ends in a `Select` |

**Shared by both kits.** `Switch` (`ui/inputs/Switch.tsx`) is the app's one switch, drawn in the web look (36×20, square thumb, grey when off, the primary colour with a ✓ when on); the TV's `SwitchItem` rows and the web's `SwitchRow` both draw it. `WebDialog` is drawn inside the TV kit's `Dialog`, so both share the portal, focus trap and return, Back and the phone sheet. The helpers of `ui/lib/` serve both. `ContextMenu` and `DialogPopup` pick their kit from the last input, below.

- **PC versus TV** (CLAUDE.md). On a computer a menu is one small `Menu` next to what opened it: dropped from its button (start or end edge; it follows the button while the page scrolls), at the pointer after a right-click, from the focused item after the Menu key. Arrows wrap, Home and End jump, typing finds a row, Enter chooses, Escape and Tab close and give focus back. A row is `menuitem` (an action), `menuitemradio` (one choice of a set) or `menuitemcheckbox` (one of several), the last two with `aria-checked`. After a touch, `ContextMenu` opens the TV's centred list instead. `DialogPopup` choosers draw the web frame with the menu's rows (`menuRows()` in `ui/overlays/dialogItems.ts` turns the TV entries into rows) after a mouse or the keyboard, and the TV list after a touch; which one is read once, when it opens, and `tv` keeps the TV list always (slideshow, Live TV guide). The player's sheets, the slideshow, the Live TV guide and the docked view-options panels stay TV. Every new menu, dialog or pop-up follows this rule.
- **One confirm.** `Confirm` (`ui/web/Confirm.tsx`) is the app's only confirmation. A plain one starts on its action, so Enter confirms. A danger one (`tone="danger"`: red icon and button) starts on Cancel, or in the name field when `typedConfirm` asks for a name, and its button waits until the name matches. Danger is for: data the person loses, an act on someone else or on everyone, granting or removing administrator rights, and the link confirm a sandboxed plugin raises. It finds its first focus through its own refs, never a page-wide search.
- **Hover hints.** Every page shows one tooltip: `TipLayer`, mounted once in `RootLayout`, reads `data-tip` (and `data-tip-title` for a bold first line) after 0.3 s of hover, at once on keyboard focus when the last input was the keyboard, and lets Escape close a focus tip together with its dialog. No element uses the browser's `title` bubble; TV buttons turn their `title` prop into `data-tip`. A `data-tip-row` mark shows its tip while its setting row has focus. In a clearable `TextInput` (every `SearchField`), Escape clears what is typed before anything around the field closes.
- **Presentational only.** Kit pieces get data, translated labels, links and handlers through props; they never fetch, read the session or know Jellyfin items. `src/features/common/cardAdapters.ts` turns items into card props. `Button` forwards every `data-*` attribute.
- **The focused look** (`CardFrame.module.css`): scale 1.1 with tv-material's timing (300 ms in, 500 ms out, `cubic-bezier(0, 0, 0.2, 1)`) and a 3dp ring in `--c-border`; `data-focus-held` draws the same. Values taken from tv-material rather than Wholphin are in `src/ui/LIB_DEFAULTS.md` (unconfirmed ones marked "guess"). The web kit shows keyboard focus as a 2 px ring and hover as a light fill.
- **Anchored overlays** (`useAnchoredOverlay.ts`): one core for placement, outside press, resize, Back, focus in and out, used by the web kit's `Menu`, `Popover`, `Select` and `TimeField`, and the admin's pickers and pop-ups (`DateRangePicker`, `PeoplePicker`, `ColumnsMenu`, the Display menu, log details); each keeps its own placement rule and markup.
- **Rows and the mouse.** `installDragScroll()` lets a mouse pull a scrollable row sideways after 6 CSS px (`DRAG_SLOP_PX`), swallowing the click that ends a drag. `installWheelScroll()` turns a vertical wheel notch into about one card sideways; only the episode strip uses it ([O-50](history/DECISIONS.md)); other rows leave the wheel to the page.
- **Touch on controls that drag** (`touchIntent.ts`): `TOUCH_SLOP_DP` (10dp), `touchIntent(dx, dy, slop)` (`undecided`, `side`, `scroll`) and `pansByDragging()`. The `Slider` (`touch-action: pan-y pinch-zoom`) takes a finger only once it moves sideways past the slop, restores its value on `pointercancel`, and treats a release inside the slop as a tap. The Home row editor's handle (`RowListPage.tsx`) picks a row up after a 400 ms rest (`HANDLE_HOLD_MS`). Known consequence: a swipe that first goes sideways past the slop and then up belongs to the slider.
- **A slider that applies at the release.** With `onDragValue` the slider shows a drag's value itself and calls `onChange` once at the release (keys still step); Settings uses it only for rows that re-lay out the page (`RELAYOUT_SLIDERS` in `src/features/common/prefModel.ts`: the interface scale). `keepPressToControl(el)` refuses `dragstart` and `selectstart` from a press until its release, so a text selection cannot steal a drag (slider, both seek bars, the TV guide).
- **Grids and the scrollbar.** `CardGrid` sizes cards from its scroller's width, so the gutter is always reserved: `scrollbar-gutter: stable` on `[data-grid-scroller]` and, while a window-scrolled grid shows, on the page (`data-grid-window`, set by `CardGrid`); see `src/theme/global.css`.

## Theme and units

### Tokens (`tools/gen-tokens.mjs`, `npm run gen:tokens`)

From `docs/spec/design-tokens.json` it writes `src/theme/tokens.css` (one `:root[data-theme='…']` block per theme: PURPLE, BLUE, GREEN, ORANGE, BOLD_BLUE, OLED_BLACK, RED, BROWN; PURPLE is also plain `:root`; all dark, [T-4](history/DECISIONS.md)), `typography.css` (`.t-displayLarge` … `.t-labelSmall`) and `themes.gen.ts`. Variables are `--c-<material-role>`, plus `--c-surface-1`/`--c-surface-3` (elevated surfaces) and `--c-inverse-surface-pressed` (the pressed fill of the Calendar's and Request content's own controls, `src/ui/webLook/webLook.module.css`). The web kit's shared look is hand-written in `src/theme/web.css` (imported by `global.css`): the `--web-*` colours (ring, field hover, chosen row, lines, pop-up surface, panel, dialog, scrim), all mixes of theme roles so they follow `data-theme`, and the `w-*` classes (text sizes `w-big`, `w-primary`, `w-heading`, `w-secondary`, `w-label`, the pop-up surface `w-pop`, a few layout helpers). The admin panel's own colours and layout classes (`--admin-*`, `adm-*`) stay in `src/features/admin/ui/adminKit.css`. Fixed colours `--fx-*` come from the spec's `fixedColors` and from a list in the generator itself (white, the log colours, the OLED drawer colours), which is not in the spec file ([Q-30](history/DECISIONS.md)). `tools/hex-colours.test.ts` fails on a hex colour in a component outside `src/theme`, except the few listed with their reason.

**Text trimming** (`src/theme/global.css`). A Compose `Text` is as tall as its font (`--t-font-height`, 1.171875 em); CSS keeps full line boxes. `t-line` (never wraps) and `t-trim` (wraps; negative block margins) are exact everywhere; `t-trimBox` (`text-box`) is for boxes with their own padding and is used only by `ListItem` and the Live TV view options title. `t-pageAlign` aligns server text with the page's side. `global.css` also sets `color-scheme: dark`, Roboto with system fallbacks (a Hebrew-capable one among them), the icon font (`fonts/wholphin-icons.woff2`, only the Font Awesome glyphs in `src/ui/icons/faCodepoints.ts`, cut by `tools/gen-icon-font.mjs`) and thin themed scrollbars.

### Units and scale (`src/theme/scale.ts`)

CSS is written in `px` with 1px = 1dp; `postcss-pxtorem` (`vite.config.ts`, `rootValue: 16`) turns it into `rem`, and the root font size carries the scale. `1PX` is a hairline that does not scale. The root size is `16px × automatic × user`: automatic is 1 below 1600 CSS px, 1.25 from 1600, 1.5 from 2400, 1.75 from 3200 (`setAutoScaleOverride()` fixes it, as the admin panel does with 1); user is `webInterfaceScale`, clamped to 50 to 200 %. JavaScript that needs real pixels uses `dp(n)`, `useDp()` or `dpCss(n)`.

### Browser baseline

Chrome and Edge 119, Firefox 128, Safari 16.4 (iOS 16.4) or newer ([T-33](history/DECISIONS.md)), set by the stylesheets' relative colour syntax and `color-mix()`. Two places change together: `BROWSER_TARGETS` in `vite.config.ts` (both `build.target` and `build.cssTarget`) and `public/browser-check.js`. The build does not rewrite newer CSS, so `:dir()` (unknown to Chrome 119; a selector list containing it is dropped whole) and `text-box` (unknown to Firefox 128) are kept out by hand, and `tools/css-engine-baseline.test.ts` fails on any `:dir()` and on `text-box` outside `global.css`.

## Internationalization and right-to-left

**Pipeline.** `tools/gen-strings.ts` (`npm run gen:strings`) turns upstream's `strings.xml` files (in the git-ignored `reference/`) into `src/i18n/locales/<tag>.json` and `locales/index.ts` (the list and lazy loaders). Keys are the Android names; `%1$s` becomes `{{p1}}`; in plurals the quantity becomes `{{count}}` with i18next suffixes; folder names become BCP-47 tags (`values-iw` → `he`, `values-b+sr+Latn` → `sr-Latn`). The output is committed.

**Web-only strings** live in `src/i18n/extra/en.json` with a `web_` prefix. `extra/<tag>.json` beside it is loaded with its locale and laid over it (`EXTRA_LOADERS` in `src/i18n/index.ts`); today `he.json` translates nearly all of them, other languages show them in English. The admin panel's texts load on first use from `extra/admin/<lang>/<area>.json` (`src/i18n/adminTexts.ts`). Components never hold literal English (`t('android_name')`); pure helpers get a translate function from `useTranslate()` (`src/features/common/useTranslate.ts`). `web_previous`/`web_next` and `web_playback_previous`/`web_playback_next` are duplicates.

**Runtime** (`src/i18n/index.ts`). English is bundled; other locales load when chosen. `setLanguage(tag)` matches exactly, then by language (legacy `iw`, `in`, `ji` handled), else the language picked on the sign-in pages (`wholphin.language.v1`), else the browser's, else English; a later call always wins over an earlier one still loading. It sets `<html lang>` and `<html dir>`.

**Right-to-left.** `isRtl()` covers ar, he, fa, ur and yi. CSS uses logical properties; details they cannot express (a flipped icon, a slide direction) use `:global([dir='rtl']) .x`, never `:dir(rtl)` (see Browser baseline). Spatial navigation is geometric; the shell mirrors its drawer keys. English shown in an RTL language is wrapped in a left-to-right isolate by the `ltrFallback` post-processor, and `withCount(label, n)` puts upstream's counted titles ("Songs (6)") inside that isolate. A value in an RTL line (".25", "100 Mbps") is protected by what its slot holds:

| The slot holds | Use |
|---|---|
| translated text or a value, by row | `<bdi>` around it (the player's sheet rows, a slider's summary) |
| always a value or other left-to-right text | `dir="ltr"` on the element (debug overlay, counters, PIN pad, addresses) |
| a value inside a plain string | `ltr(value)` from `src/lib/bidi.ts` (U+2066…U+2069); `isolate(text)` for either direction (U+2068…U+2069) |

## Preferences

### Generation

`docs/spec/preferences.json` lists every upstream preference with type, default, options, screens and a classification (`web`, `web-adapted`, `android-only`); web-only ones are in `WEB_ONLY` in `tools/gen-preferences.ts` (`WebInterfaceScale`, `WebPlayerDimVideo`, `WebDecodeAudioInBrowser`). `npm run gen:preferences` writes:

- `src/stores/preferences.gen.ts`: `Preferences` and `PreferenceKey` (lowerCamelCase of the upstream id, `Pref` or `Preference` dropped), `PREFERENCE_DEFAULTS` (durations in ms), `PREFERENCE_SCOPE` (`app`/`user`, `scopeOf()`), `PREFERENCE_PORTABILITY` (`device` for the keys in `DEVICE_ONLY_KEYS`, else `portable`), `PREFERENCE_LIMITS` (what a stored value may be; `src/api/settingsCatalog/values.ts` checks against it) and `SUBTITLE_HDR_KEYS`.
- `src/stores/preferencesMeta.gen.ts`: `PREFERENCE_META`, `PREFERENCE_SCREENS` and `ANDROID_ONLY_PREFERENCES` (each with its reason), read only by the Settings and admin pages, so the first download does not carry them.

### Storage (`src/stores/preferences.ts`, `src/stores/prefsSync.ts`)

The mode follows `settingsSync` in `/config.json` (our server's `SETTINGS_SYNC_ENABLED`, off by default; [T-135](history/DECISIONS.md)):

- **Off:** app-scoped values in `wholphin.prefs.app.v1` (one per browser), user-scoped ones in `wholphin.prefs.user.v1.<serverId>:<userId>`, only values that differ from the default ([T-15](history/DECISIONS.md)). CLAUDE.md's "persisted per user" does not match this mode ([Q-18](history/DECISIONS.md)).
- **On:** portable keys follow the person. `prefsSync.ts` reads their own document and the one the administrator set for them from Jellyfin's display preferences (client `Wholphin Web`, `src/api/settingsCatalog/displayDocs.ts`) and the defaults from our server, saves 800 ms after a change, retries every 30 s, and reads again on return to the tab. `resolveKey()` (`src/api/settingsCatalog/layers.ts`) shows the newest of the person's choice, the administrator's value and a default for everyone (the administrator's on a tie), else a default for those who never chose, else the built-in value; "only on this device" (`setDeviceOnly()`) beats all on that device. Device-only keys stay in `wholphin.prefs.app.v1`. A person whose settings once followed them keeps the layered mode in that browser.

### API and effects

`usePrefs('key')` or `usePrefs((p) => …)` in components, `getPref()`/`getPrefs()` elsewhere; `setPref(key, value)` applies upstream's side effects (`withSideEffects()`: AC3 off or stereo downmix on also turns off "prefer AC3 for surround"); `resetPref()`, `resetPrefs('app' | 'user' | 'all')`; `usePrefSource()` says where a value comes from. Most values are read where used. `bindPreferenceEffects()` (`src/app/applyPreferences.ts`) wires the global ones: `themeColors` → `<html data-theme>`, `webInterfaceScale` → `setUserScale()`, `userInterfaceLanguage` → `setLanguage()`; `signInAuto` is read once by `initSession()`.

## Data and query keys

- **The SDK.** `useApi()` gives the signed-in `Api`; code calls SDK helpers (`getUserViewApi(api)…`). Nobody builds axios instances or Jellyfin API URLs by hand, except URLs that must work in `<img>`, `<video>` and `<audio>`: images (`src/api/images.ts`), playback (`src/api/playback/urls.ts`, token as `ApiKey` because media elements send no header) and the photo viewer (`src/features/photos/photoUrls.ts`). `rawRequest()`/`postImage()` (`src/api/raw.ts`) send what the SDK cannot; `getItemsByIds()` does every chunked id read. Our own server's `/wh-api/…` is called through `ownApiRequest()` (`src/api/ownApi.ts`).
- **Keys.** `qk(...parts)` (`src/api/queryKeys.ts`) prefixes `[serverId, userId]`, so a user switch never shows another user's cache; `qkUser()` matches everything of the current user; `itemKey(id)` is the one key for `GET /Items/{id}` (`itemQuery()` in `src/api/itemQuery.ts`), shared by every feature. Seerr queries use `qk('seerr', seerrUserId, …)` (`src/api/seerr/queries.ts`).
- **Defaults** (`src/api/queryClient.ts`): fresh 30 s, kept 10 min, one retry except on 4xx, mutations never retry, refetch on reconnect. On return to the tab, stale queries on screen are read again in place (`src/api/refreshOnReturn.ts`), except lists drawn at random.
- **Live updates.** `src/api/live/connection.ts` keeps one Jellyfin WebSocket per browser (a Web Lock picks the tab; a `BroadcastChannel` passes messages to the others); `src/features/common/liveUpdates.ts` turns watched, favourite, library and account messages into the narrowest cache updates.
- **Mutations.** `useItemActions()` (`src/features/common/useItemActions.ts`: `setFavorite`, `setPlayed`, `removeFromNextUp`, `deleteItem`) patches every cached copy of the item at once (`patchItemInCaches()` in `src/api/itemCache.ts`: arrays, `{ Items }`, infinite pages, wrappers), then invalidates only queries that declared the dependency: `useQuery({ queryKey: qk('my', 'list'), meta: itemQueryMeta('played', 'favorite'), queryFn })`. Tags: `played`, `favorite`, `nextUp`, `deleted`. Untagged queries still get the in-place patch.

### The item menu and its handler registry

The TV's long-press menu is one shared component. `buildItemMenu()` (`src/features/common/itemMenu.tsx`, tested in `itemMenu.test.tsx`) lists upstream's entries in upstream's order; `useItemContextMenu()` returns `cardActions(item)` for a card and `element`, rendered once per page, which also holds the delete confirmation, "Play with" and `ItemDialogsHost`. Actions owned elsewhere go through `src/features/common/itemMenuHandlers.ts`: each starts as a placeholder toast or a default, and `setItemMenuHandlers({ … })` replaces it, returning an undo that restores only its own keys while they are still its own. Music pages use their own menu (`src/features/music/menu/`), as upstream does.

| Handler | Installed by |
|---|---|
| `addToPlaylist`, `showMediaInfo`, `chooseStream` | defaults, opening the dialogs of `ItemDialogsHost.tsx` (`openItemDialog()`, `itemDialogs.ts`) |
| `clearTrackChoices`, `sendMediaInfoLog` | `src/app/startup.ts` |
| `addToQueue`, `playMusic` | `MusicHost` (`src/features/music/MusicHost.tsx`) |

### Remembered playback choices, images, local state

- **Playback choices** (`src/stores/playbackChoices.ts`): version, audio and subtitle choices per item, plus a language choice per season and series, in `localStorage` per server and user (`wholphin.playbackChoices.v1.`, at most 3000 items). The detail pages' choosers write it and the engine reads it. Upstream keys the season choice by parent folder, so one film's choice leaked to every film in its library; here only items of a series get season and series choices.
- **Images** (`src/api/images.ts`, port of `ImageUrlService.kt`): `buildItemImageUrl()` adds no token (image routes are anonymous; `tag` changes the URL when the image changes), quality 96. `getItemImageUrl()` applies upstream's selection rules; a season or episode asks for its series' poster only when it carries `SeriesPrimaryImageTag`. Sizes become device pixels (dp × scale × `devicePixelRatio`) rounded up to `IMAGE_BUCKETS` (64 to 3840, each step at most 12.5 % larger, 10 % from 160), so similar layouts share URLs. Features use `useImageResolver()` (`src/features/common/imageResolver.ts`).
- **Local state.** All keys start with `wholphin.`; per-user ones end in or contain `<serverId>:<userId>`. Sort, filter, view options, pins and playback choices are never sent to the server (upstream keeps them locally too); upstream's own `DisplayPreferences` use (client `Wholphin`) is in `src/features/common/displayPreferences.ts`.

| Key (prefix) | Storage | Owner |
|---|---|---|
| `session.v1`, `deviceId`, `prefs.*` | local | `src/stores/session.ts`, `src/api/session.ts`, `src/stores/preferences.ts`, `prefsSync.ts` |
| `navPins.v1.`, `playbackChoices.v1.`, `home_settings.v1.`, `home_settings_source.v1.`, `suggestions.v1.` | local, per user | shell, stores, Home, `features/common/suggestions.ts` |
| `libraryDisplay.v1.`, `rememberedTab.v1.`, `collection*.v1.`, `photos.*.v1.` | local, per user | `src/lib/library/displayInfo.ts`, `detail/collection/collectionOptions.ts`, `photos/photoStorage.ts` |
| `snapshot.v1.`, `language.v1`, `player.volume.v1`, `signup.v1`, `voice.onDevice.v1` | local | `src/api/sessionSnapshot.ts`, `src/i18n`, player, setup, search |
| `scroll.v1`, `focus.v1`, `rowScroll.v1`, `entry.v2`, `shell.stack.v1`, `enhancedConfig.v1` | session (tab) | Back restore; the calendar add-on probe |

## Sessions and servers

`src/stores/session.ts` holds the state and plain mutations; `src/api/session.ts` everything that talks to the network (port of `ServerRepository.kt` and the setup view models). Components use `useSession()`, `useApi()` and `useUserId()`; other code `getSession()`.

| Stored | Where |
|---|---|
| `SavedServer` (`id` 32-hex lower case, `name`, normalized `url`, `version`, `lastUsed`) | `localStorage` `wholphin.session.v1` (Zustand `persist`) |
| `SavedUser` keyed `serverId:userId` (`accessToken` or null, `primaryImageTag`, `pin`, `requireLogin`, `emptyPassword`), and `mostRecent` | same key |
| `current` (`server`, `user`, `userDto` from `/Users/Me`, `api`), `status`, `selectedServerId`, `presetServerId`, `signedOut`, `startupStalled` | memory only |
| device id | `wholphin.deviceId`; the device name comes from the user agent (`deviceNameFromUserAgent()`: "Chrome on Windows") |

| Operation | What it does |
|---|---|
| `connectToServer(input)` | the SDK's address candidates, probed; rejects an id that is not a UUID or an unfinished setup wizard, as upstream; errors are a typed `SessionError` with the addresses tried |
| `getPublicUsers`, `getQuickConnectEnabled`, `getPublicSystemInfo` | sign-in probes (6 s; the people list 30 s, for busy servers) |
| `loginWithPassword(server, name, pw, { remember })` | `POST /Users/AuthenticateByName`; 401 becomes `invalid-credentials`; `remember: false` sets `requireLogin` |
| `initiateQuickConnect`, `waitForQuickConnect` | get a code, poll every 5 s, exchange the secret |
| `changeUser` / `switchUser` | validate the token (`/Users/Me`, 20 s) and refresh server name and version at once, save, publish |
| `needsLogin(u)`, `needsPin(u)` | no token or "require login" asks for the password; a PIN asks for the PIN |
| `leaveUser()`; `signOut()` | switch user: end the session, keep the token; sign out: `POST /Sessions/Logout` (upstream never calls it), then forget the token |
| `removeUser`, `removeServer`; `signInWithToken` | delete saved entries, ending the session if current; the development sign-in route only |

- **Preset server.** `serverUrl` in `/config.json` locks the app to one Jellyfin: `presetServerId` is set, the server list is never shown (`useSetupTarget()` answers `'users'`), and `useSetupServer()` retries an unreachable preset.
- **PIN, "require login", "stay signed in".** Local profile locks, as upstream: the PIN is a UI lock (plain text, like the rest of the store; [Q-16](history/DECISIONS.md)), the token stays the real credential, and a server sign-in clears the PIN. A protected user (`isProtected()`) is never restored at start-up. A profile with `requireLogin` (also "Stay signed in on this device" unticked) keeps no token in storage (`storedForm()`); its token lives only in the open session, and `leaveUser()` ends that session on the server too.
- **401.** One axios response interceptor covers every SDK call (all `Api` objects share axios' global instance). A 401 on a request that carried the current token calls `handleUnauthorized()`: the token is dropped, the session ends, and `signedOut` makes the sign-in page name the person.

## Generated files: do not edit by hand

| File | Generator | Source |
|---|---|---|
| `src/theme/tokens.css`, `typography.css`, `themes.gen.ts` | `tools/gen-tokens.mjs` (`npm run gen:tokens`) | `docs/spec/design-tokens.json` and the generator's fixed list |
| `src/stores/preferences.gen.ts`, `preferencesMeta.gen.ts` | `tools/gen-preferences.ts` (`npm run gen:preferences`) | `docs/spec/preferences.json` + `WEB_ONLY` |
| `src/i18n/locales/*.json`, `locales/index.ts` | `tools/gen-strings.ts` (`npm run gen:strings`) | upstream `strings.xml` in `reference/` |
| `src/features/settings/licenses.gen.json`, `licenseTexts.gen.json`, `src/api/upstream.gen.json` | `tools/gen-licenses.ts` (`npm run gen:licenses`) | production dependencies, bundled assets; the upstream commit in `reference/` |
| `src/theme/fonts/wholphin-icons.woff2`; `public/favicon.ico`, `public/icons/*.png` | `tools/gen-icon-font.mjs`; `tools/gen-icons.mjs` | `src/ui/icons/faCodepoints.ts` and `fa_solid_900.ttf`; `tools/livyafin-icon.svg` |
| `src/features/help/shots.gen.json` | `tools/help/shots.mjs` | the Help guides' scenes |

`npm run gen` runs tokens, strings, preferences and licenses in that order. Outputs are committed, so a checkout builds without `reference/`. Change the source and regenerate; after a merge, regenerate rather than resolve conflicts by hand. `docs/CODE-MAP.md` is generated too (`npm run map`) and not committed.

## How to add

### A screen

1. A page in `src/features/<feature>/` with a **default export** and a co-located `.module.css` (px as dp, `var(--c-…)`, `t-*` classes).
2. One line in `src/app/routes.tsx` under `AppShell` (drawer page) or `FullScreenLayout`, `{ path: 'queue', ...page(() => import('../features/music/QueuePage')) }`, a row in its header table naming the upstream screen, and a builder in `nav` (`src/app/nav.ts`), which `useNav()` picks up.
3. Data through TanStack Query with `useApi()` and `qk('…')` (`itemKey(id)` for one item; `meta: itemQueryMeta(...)` if item actions should refresh it). Strings with `t()`; a new one as `web_…` in `src/i18n/extra/en.json`.
4. Input: the components of the page's kit (`src/ui/web` for a web-look page, the TV kit for a TV-look page; see The UI kits); `data-focusable` and `data-focus-group` on custom pieces; the single-highlight CSS pattern; `useItemContextMenu()` for item cards; `mayTakeInitialFocus()` before a first focus; `useScrollRestore()` on inner scrollers and `data-focus-key` where positions move; `useHideBackButton()` if the page has its own Back; `submitBackdrop()` or `clearBackdrop()` (`tools/page-backdrop.test.ts` checks).
5. A new kind of library or item is not a new route: add a case to `CollectionFolderPage.tsx` or `MediaItemPage.tsx` with a pure `xxxPageFor(item)`.
6. Add a crawler scene (`tools/shots/scenes.ts`) and, for behaviour worth guarding, an e2e spec ("Adding a spec for a new area" in `e2e/README.md`); a row in `tools/code-map/where.json`.

### A preference and its settings row

1. Upstream: add it to `docs/spec/preferences.json` (id, type, default, options, string keys, `screens`, classification). Web-only: add it to `WEB_ONLY` in `tools/gen-preferences.ts`. A key that describes the device goes in `DEVICE_ONLY_KEYS` there. Run `npm run gen:preferences`; new upstream labels come with `npm run gen:strings`, web ones go in `extra/en.json`.
2. Read it with `usePrefs()`/`getPref()`; a global effect goes in `bindPreferenceEffects()`, a coupled change in `withSideEffects()`.
3. The row is drawn from `PREFERENCE_META` for the standard widgets. Its place on the web's Settings is a subject in `TOPICS` (`src/features/common/topics.ts`); `topics.test.ts` fails while a row of the regrouped screens has no home or two. Slider units, summaries, validators, visibility and `RELAYOUT_SLIDERS` are in `src/features/common/prefModel.ts`; a special control gets a case in `src/features/settings/PreferenceRow.tsx` (as `ThemePreference` does). Tests: `tools/gen-preferences.test.ts`, `src/features/settings/prefModel.test.ts`, `topics.test.ts`.

### An item-menu action

1. Add the entry to `buildItemMenu()` in upstream's position and condition (`ContextMenu.kt`); a page-dependent condition becomes a field of `ItemMenuOptions`. Extend `itemMenu.test.tsx`. Navigation or an item change is done in the entry with `nav.*` or `useItemActions()`.
2. A screen owned by another feature: add a field to `ItemMenuHandlers` with a `placeholderAction('<label key>')` default, call `getItemMenuHandlers().yourAction(item)`, and install the real one once with `setItemMenuHandlers()` from a component mounted while signed in (return its undo from the effect) or from `startup.ts`. An app-wide dialog adds a kind to `OpenItemDialog` and is drawn in `ItemDialogsHost.tsx`.
3. Albums, artists and songs: `src/features/music/menu/musicMenu.tsx` instead, or as well.

## Feature areas

One folder per area under `src/features/`. Each entry names the page files, the data hooks and the rules that the code does not make obvious. Differences from the TV app are in [DEVIATIONS.md](DEVIATIONS.md).

### Browse (`src/features/browse/`, `src/features/common/library/`, `src/api/library/`)

- **Pages.** `CollectionFolderPage.tsx` (a library or folder, with tabs for movie and TV libraries), `FilteredCollectionPage.tsx` (one genre or studio), `FavoritesPage.tsx`, and `ItemGridPage.tsx` (the generic "View more" grid at `/grid`, driven by `src/api/library/gridRequestKinds.ts`).
- **The library kit** lives below the features so that music, photos, Live TV and the playlist page can use it: `LibraryGrid.tsx` (header, virtualized grid or list with `ListDetails.tsx`, letter column, counter), `TabbedPage.tsx`, `RecommendedTab.tsx`, `TileGrid.tsx` (genre and studio tiles), the Sort, Filter and View options buttons, and `letterFocus.ts`. `LibraryGrid` takes a `GridSource` (`src/api/library/usePagedItems.ts`): a query key, a page fetcher and an optional letter lookup, so any feature can show its own request in it.
- **Data.** `usePagedItems.ts` fetches page 0 with the total count, reports every slot at once and loads later pages when their slots render; each page is its own query, so item patches reach it and Back finds it cached. `useGridState.ts` keeps sort, filter and view options per library and user; `useTabState.ts` keeps the tab in `?tab=` (and per library when "remember selected tab" is on); `recommended.ts` builds the Recommended rows. "Play all" (`librarySource.ts`) navigates to `nav.playList(...)` with the grid's sort and the filter as upstream `GetItemsFilter` JSON, which `parseQueueFilter` in `src/features/playback/engine/queue.ts` reads.
- **Focus.** The grid and its header are one `data-focus-group`; the card area is `data-focus-enter="last"`, so an arrow key from outside returns to the card focused last. The letter column is entered at the current letter (`letterFocus.ts`).

### Detail (`src/features/detail/`)

`MediaItemPage.tsx` serves `/item/:id` and picks the screen by item type: `movie/MovieDetails.tsx` (also Video, MusicVideo, Trailer, Recording), `episode/EpisodeDetails.tsx` (reached only for an episode without series ids; normal episode links open the series overview), `series/SeriesDetails.tsx`, `collection/BoxSetDetails.tsx`, `playlist/PlaylistDetails.tsx`, `person/PersonPage.tsx`. `SeriesOverviewPage.tsx` serves `/series/:id?season=&episode=` with the season tabs and the episode strip (`series/SeriesOverview.tsx`, `EpisodeStrip.tsx`).

- **Series overview.** After an arrow key the column scrolls toward the pivot of upstream's padded viewport, cut by upstream's delayed nested scroll (`OVERVIEW_Y_DELAY` = 0.33 per frame, `series/overviewScroll.ts`). The selected episode's people (`usePeopleInEpisode()` in `series/seriesQueries.ts`) show after it stays selected 250 ms; the previous list stays until the new one is ready, so the rows do not empty while the selection moves.
- **Shared pieces** are in `detail/common/` (header, play buttons, people, chapters and extras rows, `mediaReport.ts`; see its `README.md`). Stream choosers, item dialogs (`ItemDialogsHost`), playlists and theme music live in `src/features/common/`. `themeMusic.ts` is the only theme-song player and does not start while the music queue is active.

### Search and voice search (`src/features/search/`)

`SearchPage.tsx` keeps the query in `?q=` and the Discover tab in `?tab=discover`, and searches 750 ms after the last keystroke (`SEARCH_DEBOUNCE_MS`); Enter and a voice result search at once. `useSearchResults.ts` makes one request per item type with `SEARCH_LIMIT` (50) and no paging; `searchRelevance.ts` orders them. `searchExtensions.ts` is the extension point other features use: `registerSearchDiscoverProvider(...)` adds "Discover" results (registered by `src/features/discover/searchProvider.ts`). `RequestFromSearch.tsx` (in `src/features/requests/`) is the way into Request content when the library has nothing.

**Voice.** `useVoiceInput.ts` drives `voiceInput.ts`, which uses the browser's Web Speech API where it works and otherwise an on-device path (Brave, Firefox): `onDeviceRecognition.ts` records the microphone (`speechGate.ts` decides from loudness when speech starts and ends), `whisperClient.ts` talks to `whisperWorker.ts` through the messages of `whisperProtocol.ts`, and the worker runs Whisper base (8-bit ONNX, about 77 MB, pinned revision) through `@huggingface/transformers` on the CPU. The model is downloaded only after the viewer agrees. `vite.config.ts` aliases `onnxruntime-web/webgpu` to the WebAssembly build, and `package.json` points `onnxruntime-node` and `sharp` at `vendor/node-only-stub`.

### Settings (`src/features/settings/`)

- **Order.** `src/features/common/topics.ts` (shared with the admin's settings defaults) is the model of the web's own order: `QUICK_ROWS`, `TOPICS` (subjects, each a list of sections of row ids), `NAVIGATION_ONLY` (upstream rows that only linked one regrouped screen to another) and `resolveRow`, which applies the visibility rule of the upstream screen a row came from. `topics.test.ts` fails when a web-visible upstream row has no home, has two, or never shows.
- **Pages.** `SettingsHome.tsx` (`/settings`: quick rows, then one row per subject), `SettingsTopicPage.tsx` (`/settings/topic/:topic`) with `TopicRows.tsx`, `SettingsPage.tsx` (`/settings/:screen`; its `MOVED` table sends old addresses to their subject), `SubtitleSettingsPage.tsx`, `LicensePage.tsx`, `DebugPage.tsx` (outside the signed-in layout, so it opens from a failed sign-in), `QuickConnectPage.tsx` (`/quick-connect`). `SettingsLayout.tsx` is upstream's side panel (40 % of the width, at least 384 dp, full width on phones) over the copy of the page Settings was opened from.
- **Rows from data.** `src/features/common/prefModel.ts` builds screens from the generated preference metadata plus a hand-written overlay (unit conversions, summaries, validators, `DESTINATIONS`, `relaysOutPage`). `PreferenceList.tsx` draws groups; `PreferenceRow.tsx` picks the row component per widget kind and for the special rows.
- **Logs.** `src/features/common/clientLog.ts` is a ring buffer of console output, redacted before it is stored; `sendAppLogs.ts` uploads it as a Jellyfin client log document. The Debug page also shows "Measured Playback Support" (`measuredPlaybackSupport()` in `src/api/debugInfo.ts`).

### Seerr and Discover (`src/api/seerr/`, `src/features/discover/`)

Nobody signs in to Seerr in the browser. `src/api/seerr/client.ts` sends every call to our own server under `/wh-api/seerr`, which acts as the person's own Seerr account (see "Request content in server mode" below); `seerrViaServer()` is true when `/config.json` says `seerrServer`. Pictures come through the picture-only proxy at `seerrProxyPath()` (falls back to `/seerr-proxy` in a development build only; a path that is not same-origin is refused). Query strings are percent-encoded by `src/lib/seerrQuery.ts`, because Seerr rejects `+` for a space. The removed per-person sign-in is kept for reading in `../archive/seerr-per-person-sign-in/` (its `README.md` says what it did and why it went).

- `session.ts` holds the person's standing, `SeerrStatus`: `unavailable`, `checking`, `linked`, `error`, `noAccount` (can ask the owner for access) or `notEligible` (an account without a password); once per load it deletes what the old sign-in left in browser storage. `endpoints.ts` and `types.ts` cover the endpoints upstream uses; `permissions.ts`, `status.ts`, `filter.ts`, `items.ts` are pure, unit-tested rules; `queries.ts` holds the query hooks; `libraryCheck.ts` marks a title Seerr calls available but the person's library lacks.
- **Pages.** `DiscoverPage.tsx` (tabs Discover, Request, Search, Movies, TV Shows), `DiscoverMorePage.tsx`, `DiscoveredItemPage.tsx` (`/discover/:mediaType/:tmdbId`), the film, show and person pages with `useDiscoverDetails.ts` and `DiscoverDetailsRows.tsx`. `SeerrGate.tsx` renders Discover content only while the person's Seerr account answers.
- **Requests.** Every request button calls the one flow, `src/features/common/requests/useRequestFlow.ts` (film in one press, show through `SeasonsDialog.tsx`, Undo or Try again from `RequestNotice.tsx`). Discover puts `RequestOptionsDialog.tsx` in front of it (4K; profile and folder for advanced users).
- **Elsewhere.** `DiscoverDrawerFlag` in `src/app/layouts.tsx` shows the drawer's Discover entry only while the status is `linked` and installs the search provider; `DetailDiscover.tsx` adds the Discover rows to movie, series and person pages; `backdropStore.ts` sends Seerr artwork to the shell's backdrop.

### Request content (`src/features/requests/`)

A web-only page at `/requests`: search Seerr and request titles, or with nothing typed, "Your requests". `RequestsPage.tsx` holds the web kit's `SearchField`, `KindSwitch` (`kindFilter.ts`) and `LinkedRequests`, which shows either `MyRequestsList` or `ResultsList` (`TitleRow`, `FoundRow`); `RowButton.tsx` picks a row's one button from its status (rules in `src/features/common/requests/requestStatus.ts`); `quota.ts` shows Seerr's limits. Without a Seerr account the page shows `AccessPanel.tsx` (ask the owner, with a note; `accessQueries.ts` reads the ask again every minute); an account that may browse but not request gets `useBrowseOnlyAccess.tsx` and `AskAccessDialog.tsx`. The drawer shows the entry whenever the deployment has Seerr (`useSeerrConfigured()`). This page and the Calendar draw with the web kit, plus their own stylesheet `src/ui/webLook/webLook.module.css`.

### Live TV (`src/features/livetv/`)

- **Pages.** `LiveTvView.tsx` (tabs Guide, DVR Schedule and one per recording folder; reached from `/livetv` and the library route), `RecordingsView.tsx` (one recording folder, `/recordings/:itemId`). `tabArrival.ts` decides whether a loaded tab takes focus (a keyboard choice yes, a click no).
- **Data and grid.** `liveTvApi.ts` holds every Live TV call with upstream's parameters. `useGuide.ts` (port of `LiveTvViewModel`) loads all channels at once and programs per window of channels around the focused row. `guideModel.ts` is pure: a 48-hour window (`MAX_HOURS`), programs to cells, "No data" fillers, layout constants (240 dp per hour, 64 dp per row). `GuideGrid.tsx` is one scroll box with a sticky timeline and channel column that renders only the rows and hours in view, a small overscan and the focused cell (hand-written virtualization). `NowLine.tsx` redraws alone on its tick.
- **Write guard.** `createTimer`, `createSeriesTimer`, `cancelTimer` and `cancelSeriesTimer` are real code that the Record buttons call; the app has no switch that disables them. The guards are in the tests: `e2e/specs/livetv.spec.ts` and the crawler's `mockLiveTvWrites` (`tools/shots/scenes.ts`) answer every write under `/LiveTv/Timers`, `/LiveTv/SeriesTimers` and `/LiveTv/Recordings` themselves (project rule after a test recording filled a disk; [history/DECISIONS.md](history/DECISIONS.md) T-30). Recording has never run against a real server.

### Music (`src/features/music/`)

- **Service** (`service/musicService.ts`, port of `MusicService.kt`): one app-wide queue at module level, so music plays on while the person navigates; imported on the first play. Two `<audio>` elements that are never in the page: one plays, the other preloads the next direct-play track in the last 30 s, and they swap. State is `src/stores/musicQueue.ts`, written only by the service; queue rules are pure in `queue/queueOps.ts`.
- **Streams and reports.** `service/streamUrl.ts` builds the container list from `audioFileSupport()` (`src/api/playback/capabilities.ts`, `canPlayType` only) and has the server transcode anything else to MP3. Reports use the player's `ProgressReporter` (`src/api/playback/reporting.ts`).
- **`MusicHost.tsx`**, mounted once in `src/app/layouts.tsx`: the drawer's "Now playing" entry (kept 2 hours while paused), stops music when a video route opens or the user changes, pauses it while another unmuted video plays, installs the item menu's queue handlers, renders `MiniPlayer.tsx` (which reserves room with `body[data-music-bar]`).
- **Pages.** `MusicLibraryPage.tsx` (tabs in `library/musicTabs.ts`; Albums, Artists and Songs on `LibraryGrid`), `AlbumPage`, `ArtistPage`, `SongPage`, and `NowPlayingPage.tsx` with `nowplaying/` (virtual queue list, lyrics, seek bar, a bar visualizer whose Web Audio analyser `service/visualizerTap.ts` creates only when turned on). Music items have their own menu (`menu/`).

### Photos, the slideshow and the screensaver (`src/features/photos/`)

`PhotoFolderPage.tsx` shows a photo or home-video library or an album on `LibraryGrid` in its whole-page scroll mode (`pageScroll`). `SlideshowPage.tsx` (`/slideshow/:parentId`) steps through the folder in the grid's sort and filter, runs the timer (`slideshowTimer.ts`), plays clips inline and replaces `?id=` with the photo on screen, so a reload, a link, Back and Forward return to it. `SlideshowStage.tsx` draws with zoom, pan, rotation and a colour filter (`slideshowModel.ts`); `photoUrls.ts` asks for a screen-sized image, not the original. `src/lib/screenWakeLock.ts` holds the Screen Wake Lock for named holders (player, slideshow, screensaver) and takes it again when the tab is shown.

**The in-app screensaver.** `AppScreensaver.tsx` (mounted once in `src/app/providers.tsx`, idle while nobody is signed in) and `screensaverItems.ts` draw it; `src/features/common/screensaverService.ts` (port of `ScreensaverService.kt`) is the idle timer, with `pulse()` on every input, `keepScreenOn(keep, holder)` for pages that must not be interrupted (the running slideshow) and `start()` for the Settings row. Before showing anything it asks `mediaPlaying()`: a playing `<video>` or `<audio>` in the page, or a registered probe (`addMediaPlayingProbe()`) for media outside the page. The music service registers one; **a new player whose media element is not in the document must register a probe**, or the screensaver will start over it.

### The release calendar (`src/features/calendar/`)

A web-only page at `/calendar` for coming episodes and films from the Jellyfin Enhanced plugin (data side: [spec/08-calendar-jellyfin-enhanced.md](spec/08-calendar-jellyfin-enhanced.md); design: [spec/design/calendar.md](spec/design/calendar.md)). The plugin's code is not used, only its API.

- **Data** (`api.ts`): `GET /JellyfinEnhanced/public-config`, `/arr/calendar?start&end` for the visible period and `/items/by-providers` when Play needs an id (`playTarget.ts`). The answer to "does this server have the plugin" is kept in `sessionStorage` (`wholphin.enhancedConfig.v1`) for 30 minutes; the drawer's Calendar entry (`CALENDAR_ID` in `src/app/shell/drawerItems.ts`) shows only when the plugin has the calendar on. Requests go through the app's Seerr client and the one request flow (`useEntryActions.ts`). Pure and unit-tested: `calendarDates.ts`, `calendarEntries.ts` (AND, OR, NOT filters, collapsing episodes), `calendarFormat.ts`, `playTarget.ts`.
- **State** (`useCalendarState.ts`): view and day in the address (`?view&date`); view and filters are per-user web preferences (`WebCalendar*`, added in `tools/gen-preferences.ts` with no Settings row).
- **Views.** `MonthGrid`, `WeekView`, `DayView`, `AgendaView`, and below 700 px `PhoneMonth` and `PhoneDayList` (`useCalendarLayout.ts`); one list row, `CalendarRow.tsx`. `CalendarOverlays.tsx` draws the hover bubble, the right-click menu (the kit's `Menu`), the "N more" day list (the kit's `Popover`) and details; `CalModal.tsx` is the Calendar's dialog, the kit's `WebDialog` with the Calendar's colours. `calendarDom.test.tsx` tests the markup; `fixtures.ts` holds invented answers for the picture scenes (`tools/shots/scenes/calendar.ts`). No end-to-end spec: the test servers do not run the plugin.

### Item editor and Help

`src/features/itemEdit/` is the administrators' editor at `/item/:id/edit` (`ItemEditPage.tsx` with metadata, images, identify and manage tabs; `itemEditApi.ts` is its only network code). Save sends only `SAVED_FIELDS` (`metadataModel.ts`), the fields Jellyfin's `UpdateItem` reads, each as read unless edited. **On every Jellyfin upgrade, compare `SAVED_FIELDS` with `ItemUpdateController.UpdateItem`:** a field the server starts reading that the list lacks would be blanked on every save. `src/features/help/` serves `/help` and `/help/:guideId`: picture guides from `guides.json`, pictures in `shots.gen.json` (made by `tools/help/shots.mjs`), texts per language in `texts/`.

## Playback

Code: `src/features/playback/` and `src/api/playback/`. The engine's contract (state fields, commands, start sequence) is in `src/features/playback/engine/README.md`; the server's answer per test file is in `engine/PLAYBACK_MATRIX.md`.

### What runs where

| Work | Where |
|---|---|
| what the browser can decode; the device profile | the browser (`capabilities.ts`, `probeMedia.ts`, `deviceProfile.ts` in `src/api/playback/`) |
| direct play, remux or transcode for one file | Jellyfin, in its answer to `POST /Items/{id}/PlaybackInfo` |
| decoding a directly played file | the `<video>` element, or the eac3-web-player library for sound the element cannot decode |
| remux and transcode | Jellyfin, delivered as HLS; fed by hls.js over Media Source Extensions, or by native HLS on Apple WebKit |
| text, ASS and PGS subtitles | the browser (HTML, jassub/libass, libpgs) |
| DVD (VobSub) and DVB subtitles | burned in by the server (forces a video transcode) |
| progress reports | the browser to Jellyfin; our own server sees no media |

### The engine (`engine/`)

A port of upstream `PlaybackViewModel.kt` and its services. One playback at a time: `getPlaybackEngine()` is page-wide, owns one `<video>` (mounted by `PlayerSurface.tsx`) and publishes `usePlaybackStore` (`store.ts`); `usePlaybackSession(dest, onExit)` starts it for a route and stops it on unmount. In a development build it is also `window.__playback`, which the layout tests use to put the strip into states a test item lacks.

| Part | File | What it does |
|---|---|---|
| Destination, PlaybackInfo | `destination.ts`, `playbackInfo.ts` | `/play/...` parameters to a `PlaybackDestination`; the request body and the reading of the answer |
| Queue | `queue.ts` | a playable item plus its context (episode continues the season, movie gets its parts); a container becomes a queue; cinema intros when starting at 0. `queueForPlayedItem` cuts the context at the item, so the next entry is never the same media again (`isSameMedia`) |
| Stream choice | `src/api/playback/streamChoice.ts`, `trackSelection.ts` | version, audio and subtitle from remembered choices and language preferences |
| Backends | `backends.ts` | `native` (progressive file), `hlsjs`, `native-hls`, `eac3` (`Eac3Backend`); hls.js is imported only when a stream needs it |
| Fallback ladder | `fallback.ts`, `watchdog.ts` | direct play, then remux, then transcode, then an error. Flags only go down, so it cannot loop. Triggers: a media error, a fatal hls.js error, no `canplay` within 20 s (direct) or 45 s (HLS), time advancing without frames, a failed track switch. `fileCheck.ts` reads one byte when a stream fails |
| Reporting | `src/api/playback/reporting.ts` | `ProgressReporter` (shared with music): Start on the first `playing`, Progress every 5 s (also while paused) and on pause, seek and track change, Stopped on every exit with `fetch(keepalive)`; transcodes also get `DELETE /Videos/ActiveEncodings`, live streams are closed |
| Segments, Next Up, trickplay | `segments.ts`, `nextUp.ts`, `trickplay.ts` | intro and other segments checked every 500 ms; the Next Up panel and countdown; sprite tiles for the seek preview |
| Platform | `src/api/playback/platform.ts`, `src/lib/screenWakeLock.ts` | Media Session; the screen wake lock (`holdScreenOn('player', on)`) |

`engine.restartWith(patch)` is the one restart request (track changes, quality). Item patches reach the playing item and its queue through `onItemPatched()` (`src/api/itemCache.ts`, subscribed in `store.ts`).

### Capability probes and the device profile

`canPlayType` is wrong often enough in two places that `probeMedia.ts` asks "did you just play it": three embedded clips of a fraction of a second (Matroska with H.264 and AAC; AC-3; E-AC-3), loaded from a `blob:` address into a detached, muted element. `probePlayback(clip)` resolves `ok`, `error` or `timeout` (2 s). Pure functions in `capabilities.ts` turn answers into decisions, where the unit tests sit: `matroskaSupported`, `matroskaCodecSupported`, `confirmDecode` (AC-3 and E-AC-3: only an explicit `error` overrules a yes), `browserToneMapsHdr` and `hdrPlayable` (the one check by engine: Chromium on a desktop converts HDR for an SDR display, as in Jellyfin's web client). Results are cached for the page's life.

`buildDeviceProfile()` (`deviceProfile.ts`) follows Jellyfin's web client in three choices named in its header:

- **Containers.** MP4 and WebM by type checks; Matroska when the probe played, listing only codecs flagged in `Capabilities.matroska` (Chromium plays Matroska with undecodable audio as a silent film).
- **Second audio track.** Without `video.audioTracks` (every browser but Safari) the VideoAudio profile carries `IsSecondaryAudio = false`, so the server remuxes for any track but the first. Not added when the browser decodes sound itself (below).
- **Subtitles.** Text and ASS are `External` (ASS burned in when the ASS preference asks); PGS `External` while "Direct play PGS" is on; DVD and DVB always `Encode`.
- **HDR and copying.** Range types come from `Capabilities.hdr`; the HDR override preferences force either way. The HLS profile lists every video codec the browser decodes, so a file with one unplayable stream gets that stream converted and the video copied.

### Sound decoded in the browser (AC-3, E-AC-3)

With the web preference `webDecodeAudioInBrowser` on and `caps.browserDecode` true (eac3-web-player's `canPlayHere()`), `browserDecodePlan()` (`engine/browserDecode.ts`, pure) sends a direct-played file to `Eac3Backend` instead of the plain element when the element cannot open the Matroska, cannot decode its AC-3 or E-AC-3 sound, or would have to play an audio track other than the first. The library copies the picture into a media source and decodes the sound; it is loaded only when a file needs it. `deviceProfile.ts` then adds AC-3 and E-AC-3 (and Matroska for browsers that cannot open it) to the direct-play lists only; the HLS output stays what the browser decodes itself, so the fallback path is unchanged. A library error steps down the ladder like any direct-play failure.

### Subtitles (`engine/subtitles/`, `SubtitleLayer.tsx`)

`subtitles/loader.ts` turns the chosen stream into one of five forms:

- `text`: the server's track events (WebVTT as fallback) parsed into cues, drawn as HTML by `SubtitleLayer` in the subtitle preferences' style, scaled to the video height (the HDR style set when "different for HDR" is on).
- `ass`: the script and the item's font attachments for `AssSubtitles.tsx` (jassub: libass in a worker, on a canvas; loaded only for an ASS track; `vendor/rvfc-polyfill` stands in where `requestVideoFrameCallback` is missing). The "built-in" ASS mode turns it into text cues.
- `pgs`: the whole `.sup` stream, checked by `looksLikePgs()`, for `PgsSubtitles.tsx` (libpgs in its own worker, its own chunk). The canvas takes the video's box and `object-fit`, is redrawn on animation frames, and uses the "Image subtitle opacity" preference.
- `burn-in`: drawn into the picture by the server. `unavailable`: no client delivery for this play method.

All renderers mount in `SubtitleLayer`, inside `PlayerSurface` beside the `<video>`. Its props: `hidden` (a seek is in flight: `useSeekHold.ts` with the pure state machine `engine/seekHoldState.ts` hides lines until the new frame is drawn, so an old line never shows over a new picture), `raised` (controls showing: text gets a larger bottom margin and PGS moves up by `--player-strip-h`, `RAISED_BY` in `subtitles/style.ts`) and `lifted` (ASS steps up for the skip indicator or seek bar).

**Line direction.** `subtitles/direction.ts` (pure) gives each cue line its own base direction, written as `dir`; the text is never reordered. `trackLayout()` reads what the whole track says once, including tracks that store right-to-left punctuation at the line start. For ASS, `subtitles/assDirection.ts` sets `Encoding: -1` on every style of a right-to-left script in reading order, and adds a mark where the first strong character would mislead libass. **Style options:** while the player's subtitle style sheet is open the store's `subtitleSample` is true and `SubtitleLayer` draws a sample line. `subtitleStyleReach()` says what the options can change on screen (`text`, `image`, `styled`, `burned`).

### The queue and the episode change

- **The address follows the queue** (`PlaybackPage.tsx`). When the queue moves on, the page replaces `/play/<id>` with the entry now playing, marked with the history state `playbackFollowsQueue`. While the address carries that mark, the destination that started the engine stays the session key, so there is no restart: one PlaybackInfo request, same `<video>`. The mark is read from the history state, not by comparing ids. It also calls `skipNextPageFade()`. `/play/list/...` (`PlaybackListPage.tsx`) keeps naming the list.
- **The held picture.** Before moving to another entry, `holdFrame()` in `engine.ts` draws the current frame into a canvas after the element (`data-player-held-frame`) and sets `frameHeld`; `releaseFrame()` removes it once the new entry has a frame, and on every exit. `PlayerView` shows its black cover (`data-player-cover`) only while loading with no frame held. `queuePosition()` gives `hasPrevious` and `hasNext`, which grey out Previous and Next; the Next Up panel never offers the media that is playing.

### The player UI (`PlayerView.tsx`, `ui/`)

`PlaybackPage.tsx` and `PlaybackListPage.tsx` build the destination, hide the shell's Back button, start the session and render `PlayerView` (a port of upstream's `PlaybackPage.kt`: video, overlay, seek feedback, Skip button, Next Up, dialogs, error screen with Retry and "Play with transcoding"). The controls overlay is modelled on Jellyfin's web player, not the TV ([history/DECISIONS.md](history/DECISIONS.md) O-34, O-37, T-60).

- **Layout.** A top strip (`ui/PlayerTopBar.tsx`: Back, title, clock) and the control strip at the bottom (`ui/Controller.tsx`): line 1 is elapsed time, `ui/SeekBar.tsx` and remaining time or Live (clocks from `formatClock()`, `dir="ltr"`); line 2 is one row in the same physical order in every language: `data-player-group="left"` (settings, favourite, picture in picture, volume), "Ends at", `transport`, a running segment's Skip, `right` (subtitles, audio, chapters, queue, fullscreen). Nothing is drawn between the strips unless the web preference `webPlayerDimVideo` is on.
- **One height.** `--player-strip-h` (`PlayerView.module.css`) is `max(46PX, min(62px, 12.8dvh))`, two rows `max(72PX, min(100px, 12.8vh))`; `Controller.module.css`, the sheets, the subtitles and the debug overlay all read it.
- **Sheets.** Every dialog is drawn by `ui/PlayerSheet.tsx` inside the player (so it stays visible in fullscreen), with `placement` `bottom-left`, `bottom-right` or `center`. The open one is a `PlayerDialog` (`ui/types.ts`); `STRIP_SHEETS` keep the controls up. Chapters and queue are `ui/PlayerPanel.tsx` panels (H and Q in `ui/keymap.ts`). `ui/SubtitleStyleSheet.tsx` reuses Settings' `SUBTITLE_STYLE` screen (`buildScreen()` and `PreferenceList`): the one place the player renders settings components.
- **Pointer.** `ui/usePictureGestures.ts` handles the picture: moving shows the controls, the wheel sets the volume. A mouse click waits `CLICK_WAIT_MS` (250 ms) in `createClickGate` (`ui/useMouseClickGate.ts`) so a double click toggles fullscreen without toggling play. Auto-hide is `useControllerView` (`src/ui/lib/`), shared with Now Playing.
- **Keys.** `ui/usePlayerKeys.ts` runs in the capture phase, before the global navigator. ArrowUp and ArrowDown outside the strip and sheets change the volume (`stepVolume`, 5 % a press, `ui/volumeStep.ts`); inside them they move focus. `ui/keymap.ts` holds single-key shortcuts, `ui/holdSeek.ts` and `engine/seekAcceleration.ts` the hold-to-seek steps.
- **Web additions.** `ui/useScreenModes.ts` (fullscreen, picture in picture), `ui/VolumeControl.tsx` (mute and a hover slider), `ui/FavoriteButton.tsx` and `FavoriteToggle.tsx` (the playing media only, through `useItemActions()`), `ui/DebugOverlay.tsx`.
- **Touch.** A release is a tap after at most `TAP_SLOP_PX` (10 px) and `TAP_MAX_MS` (500 ms) (`ui/touchTaps.ts`). One tap shows or hides the controls; two taps in the same third of the picture skip (sides) or toggle fullscreen (middle); the finger rules decide even when Chrome on Android adds a `dblclick`. `PHONE_STRIP_QUERY` (`ui/usePhoneStrip.ts`: a coarse pointer and a narrow or low window; the CSS repeats it) gives one row of finger-sized buttons with More, which opens `ui/MoreSheet.tsx` for the rest, and a minimum size for text subtitles. A mouse screen never gets it.

## Admin panel (`src/features/admin/`)

A web-only area for administrators of the Jellyfin server, with no upstream counterpart. Plan: [spec/admin/build-plan.md](spec/admin/build-plan.md); what the server's API does: [spec/admin/probe-results.md](spec/admin/probe-results.md); the plugin settings host: `tools/admin/PLUGIN-HOST.md`. Decisions: [history/DECISIONS.md](history/DECISIONS.md) T-97, T-98, T-107, T-108, T-112 to T-116.

### Entry and gate

`/admin` is one route group in `src/app/routes.tsx`, loaded lazily behind `RequireAdmin` (`shell/RequireAdmin.tsx`). It refetches `/Users/Me` on entry; `gateDecision()` (`shell/gate.ts`, pure) lets a cached administrator in while it checks, makes anyone else wait, and sends a non-administrator Home. The server enforces the rights anyway. `AdminLayout` loads the global stylesheet `ui/adminKit.css`, joins the live connection (`useAdminLive()`) and sets the interface scale to 1 while the area is open (`setAutoScaleOverride`, `src/theme/scale.ts`). `shell/subjects.ts` lists the subjects in the side menu's order.

### Folders

| Folder | What is in it |
|---|---|
| `shell/` | layout, gate, subject list, quick actions and their Customise dialog, the restart line (`restartLine.ts`, `restartReasons.ts`), Restart and Shut down dialogs, Display menu |
| `overview/` | the Overview: tiles, charts, Now playing, volumes, tasks, Needs attention |
| `server/`, `users/`, `libraries/`, `devices/`, `playback/`, `maintenance/`, `network/` | the pages of those subjects, each with a pure model file and its tests (`serverModel`, `usersModel`, `librariesModel`, `activityModel`, `devicesModel`, `playbackModel`, `maintenanceModel`, `logModel`, `networkModel`) |
| `livetv/` | tuners, guide providers, channel mapping, recording settings; never the recording or timer calls |
| `plugins/` | installed plugins, catalogue, install, repositories, and the settings host: `PluginSettingsFrame.tsx` runs a plugin's own page in a sandboxed frame (`public/admin-plugin-host/`, opaque origin, no network) and answers its calls; `bridgeGuard.ts` checks every message, `settingsBridge.ts` lists what a plugin may ask |
| `signups/` | the sign-up and reset list and its dialogs, over `src/api/signup/` |
| `seerrAccess/` | Request content's connection page (`/admin/server/requests`) and the access asks |
| `settingsDefaults/` | default settings and presets (`/admin/users/settings`) and one person's settings (`/admin/users/:userId/settings`) |
| `ui/`, `api/`, `statistics/` | the admin kit, the data layer and Statistics (below) |

### The admin kit (`ui/`)

The panel's general controls are the web kit (`src/ui/web`: buttons, fields, selects, menus, `WebDialog` and `Confirm`, checks, chips, rows, tips, line icons; see The UI kits). `ui/` keeps what only the panel uses: page bar and tabs, panels, stat tiles and charts, the spreadsheet-like `DataTable` (`dataTableModel.ts`, `ColumnsMenu`, `tablePrefsStore.ts`; rows become cards on phones), `Pager`, `SaveBar`, `NoticeStack` (`notices.ts`), `DateRangePicker`, `PeoplePicker`, `FolderBrowser`, `EmptyState`, `DangerStrip`, and `useAdminAction` (busy, try, notice, refresh). Hints in the panel are the app-wide `TipLayer` tooltips reading `data-tip`, never `title` (`e2e/specs/admin-components.spec.ts` fails on any `title`). Panel colours are `color-mix` of theme roles (`--web-*` in `src/theme/web.css`, `--admin-*` in `ui/adminKit.css`); tile and app colours are the fixed tokens `--fx-admin-tile-*` and `--fx-admin-app-1..4`.

**Settings from field lists** (`ui/fieldList.ts`, `ui/FieldRows.tsx`; plan: [spec/admin/field-lists-plan.md](spec/admin/field-lists-plan.md)). A settings page lists its fields, each with its config path, kind (`switch`, `number`, `text` or `select`), limits, unit, choices and label and help keys; `FieldRows` draws each as the kit's `SwitchRow`, or a `FormRow` with a `NumberField`, `TextInput` or `Select`, bound to the page's draft (the unsaved dot, problems, the help line). `fieldList.ts` (tested) gives the Save bar its names and maps a problem across fields to its rows. Built this way so far: Playback (`playback/playbackFields.ts`), Server > General (`server/ServerGeneralPanel.tsx`) and Library defaults (`libraries/libraryDefaultsFields.ts`); parts that are not plain fields stay hand-written. Network still has its own older table (`NET_FIELDS`, `network/networkModel.ts`); the plan gives the order of the other pages.

### Data layer (`api/`)

- **Keys and writes.** Every key is `adminKey(area, ...)`, which is `qk('admin', area, ...)` (`keys.ts`). Whole-object resources (server configuration, named configurations, a user's policy, library options) go through `configQueue.ts` with `resources.ts`: one queue per resource that reads a fresh copy, applies only the changed paths and posts the whole object. `raw.ts` holds the calls the SDK sends wrongly. `useDraft.ts` keeps edits over a server value (changed paths, count, a router blocker); `useAdminMutation.ts` toasts errors, invalidates narrowly and never retries.
- **Charts.** `playStats.ts` reads plays from the Playback Reporting plugin through fixed SELECTs, each checked by `isReadOnlySelect`, and falls back to the activity log; `statsQueries.ts` holds the hooks. Ticks (100 ns) are converted in `ticks.ts`.
- **Live.** The panel shares the app's one Jellyfin WebSocket (`src/api/live/connection.ts`: a Web Lock picks the tab that holds it, a BroadcastChannel passes messages to the others). `adminSocket.ts` asks for the admin topics (`ADMIN_TOPICS`: sessions, scheduled tasks, activity) while an admin page is open and lets go `SOCKET_GRACE_MS` after the last one; `liveReducer.ts` (pure) turns each message into cache writes, and `liveStore.ts` keeps socket state, a pending restart and the power state. Queries poll slowly while the socket is up and at their own rate while it is down (`useLivePoll`).

### Statistics, texts and tests

`/admin/statistics`: `useStatistics.ts` reads every Seerr request through the app's Seerr client (so our server's `/wh-api/seerr`, acting as the administrator's own Seerr account), the requested titles and each person's watch state from Jellyfin, and first plays from Playback Reporting when installed. The full page shows only when that Seerr account has `MANAGE_REQUESTS`; otherwise `JellyfinOnlyStats.tsx`. `statsModel.ts` (pure, tested) joins requests and plays by title; `RequestsPanel.tsx` and `PeoplePanel.tsx` are the two tables. Research: [spec/admin/statistics-research.md](spec/admin/statistics-research.md).

Texts are `web_admin_*` keys in `src/i18n/extra/admin/en/*.json`, with Hebrew in `src/i18n/extra/admin/he/`. Unit tests sit next to the pure files. The `admin` Playwright project (`e2e/specs/admin-*.spec.ts`) runs only against the admin panel's own throwaway server (`assertThrowaway` in `e2e/fixtures/env.ts`), one admin test at a time (`e2e/fixtures/adminLock.ts`); `admin-plugin-host.spec.ts` loads real plugins' settings pages and a hostile page under the real host policy.

## Our own API: sign-up, Quick Connect, Request content

Besides serving the app, `server/` has JSON routes under `/wh-api/`. Each feature is off until its server key is set; `server/app.ts` mounts only what is on, and any other `/wh-api/*` path is a JSON 404 (never `index.html`). The app learns what is on from flags in `/config.json` (`src/api/config.ts`). Plans: [spec/auth/registration-plan.md](spec/auth/registration-plan.md), [spec/auth/quick-connect-popup-plan.md](spec/auth/quick-connect-popup-plan.md), [spec/auth/qr-one-tap-plan.md](spec/auth/qr-one-tap-plan.md), [spec/auth/seerr-no-sign-in-plan.md](spec/auth/seerr-no-sign-in-plan.md).

### The switches

| Server key (with what it requires) | Turns on | Routes | Keeps in `DATA_DIR` | `/config.json` flag |
|---|---|---|---|---|
| `SIGNUP_ENABLED` (`SIGNUP_SECRET`, `SIGNUP_PUBLIC_URL`, `DATA_DIR`) | sign-up with approval, password reset | `/wh-api/signup` | `signup.json` | `signup`, `publicUrl` |
| `QC_POPUP_ENABLED` | "Someone wants to sign in as you" | `/wh-api/qc` | nothing | `qcPopup` |
| `QC_ONE_TAP` (optional `QC_HOME_NAME`, `QC_HOME_INTERFACES`) | one-tap QR sign-in at home | `/wh-api/qc/qr` | nothing | `qcQr` |
| `SEERR_SERVER_MODE` (`SEERR_URL`, `DATA_DIR`, and `SEERR_API_KEY` or `SIGNUP_SECRET`) | Request content and Discover | `/wh-api/seerr`, `/wh-api/seerr-access`, `/wh-api/seerr-access/admin` | `seerr-access.json`, `seerr.json` | `seerrServer` |
| sign-up or Request content on | the list of accounts left without a password | `/wh-api/seerr-access/no-password`, `.../admin/no-password` | `no-password.json` | `noPasswordList` |
| `SETTINGS_DEFAULTS_ENABLED` (`DATA_DIR`) | default settings and presets (`server/settings/`: any signed-in person reads, administrators change) | `/wh-api/settings` | `settings.json` | `settingsDefaults` |
| `SETTINGS_SYNC_ENABLED` | settings follow the person through Jellyfin's display preferences (see Preferences) | none | nothing | `settingsSync` |

Each feature reaches Jellyfin at `JELLYFIN_INTERNAL_URL`, else `JELLYFIN_URL`. `DATA_DIR` must be absolute and outside `dist/` (the static handler would serve it); `server/dataStore.ts` writes one JSON file per concern, atomically, through one queue per file. A missing or invalid key stops the server at start with a readable message; the start-up log says which features are on, never a value.

### Shared server pieces

- **`server/apiKit.ts`**: `jsonApi(app, options)` registers, before any route, the same-origin guard (`sameOriginJson.ts`: writes only from our origin and only as JSON), the body limit, the cache header and `onError`, and returns `answer` and `refuse` (with Retry-After); `adminGate` is the administrator check. Every JSON router uses it and keeps its own codes, words and limits.
- **Who is asking**: `signedIn.ts`, `adminCheck.ts` and `qcPopup/userCheck.ts` send only the token from the app's Jellyfin Authorization header to Jellyfin's `/Users/Me` and cache working answers briefly; `server/app.ts` makes one user check and one administrator check per Jellyfin address for all routers.
- **Text and the app side.** `server/text.ts` has `hasControlChars` and `hasHiddenChars` (also direction marks and zero-width characters) for names, queries and text an administrator reads. In the app, `src/api/ownApi.ts` makes one call (`ownApiRequest`: same origin, no cookies, never cached; an `index.html` answer counts as none) and provides `OwnApiError` and `isOwnApiCode`, which the sign-up and Seerr-access clients extend.

### Sign-up, password reset and the live status channel

`src/api/signup/` is the contract and the rules: `types.ts` and `errors.ts`, `client.ts` (one function per route), `engine.ts` (the state machine the server runs: requests, leases, idempotent decisions, clock rules, erasing), `plainApi.ts` (the same engine in memory for the app's tests), `fixtures.ts`, `solveBotCheck.ts` (solves the ALTCHA proof of work with WebCrypto, so the CSP needs nothing new) and `finish.ts` (the last step: claim the one-time password, sign in with it, set the person's own password in Jellyfin, then tell our server it is done). The server half is `server/signup/`: `routes.ts`, `botCheck.ts` (signed challenges, each solution accepted once), `secrets.ts` (everything derived from `SIGNUP_SECRET`: AES-256-GCM sealing of one-time passwords and emails, digests, bot-check keys), `rateLimit.ts` (in memory only, no address on disk) and `mail.ts` (sends nothing yet). The forms are `src/features/setup/RequestForm.tsx` with `SignUpForm` and `ResetAskForm`; the admin side is `src/features/admin/signups/`. When sign-up finishes and Request content is on, the "Requests" tick is given through `server/seerrAccess/signupGrant.ts`.

**Live status.** `server/signup/events.ts` serves Server-Sent Events: `POST /wh-api/signup/events` (the waiting device, with its ticket) and `GET /wh-api/signup/admin/events` (the admin panel); Request content's admin routes have their own `/events`. Streams carry no data, only "changed"; the page then refetches with its usual calls. `src/api/signup/events.ts` reads them with `fetch` (`followEvents`, `followAdminEvents`), closes them while the tab is hidden and backs off after errors.

### Quick Connect pop-up and QR one-tap

- **Pop-up.** A new device announces its Quick Connect for a person (`POST /wh-api/qc/announce`); that person's signed-in pages ask every 5 s while visible (`src/features/settings/useQcRequests.ts`, never for administrators) and `QcRequestHost.tsx`, mounted once in `src/app/layouts.tsx`, shows `QcRequestCard.tsx`: the device's label from a closed list (`server/qcPopup/match.ts`, `src/api/qcPopup/device.ts`), six boxes to type the code shown on that device, Not me and Approve. The card never shows a code. Approving calls Jellyfin's `POST /QuickConnect/Authorize` through `approveQuickConnect.ts`, the one call behind every approve button. Our server keeps nothing on disk.
- **QR one-tap.** At home only (`server/qcPopup/home.ts`: one of the server's own networks, or exactly the public IPv4 the site's name resolves to; never loopback), the device showing a QR gets a short-lived number from `/wh-api/qc/qr` (`src/features/setup/useQrNonce.ts`), and the link (`src/api/qcPopup/quickConnectLink.ts`) carries it with the code. A phone that scans it opens `/quick-connect` (`QuickConnectAfterScan.tsx`), whose client asks `/wh-api/qc/qr/check` whether one tap is allowed. The number and code are taken out of the address at start-up, before anything can log them. Our server never sees the code.

### Request content in server mode (Seerr)

Nobody signs in to Seerr. Our server holds one Seerr API key and acts for each viewer as their own Seerr account (`server/seerrAccess/`, put together by `serverMode.ts`):

- **The key and the client.** `keyStore.ts`: `SEERR_API_KEY` wins; otherwise the key an administrator sets in the admin panel, sealed in `DATA_DIR/seerr.json` with a key derived from `SIGNUP_SECRET`, written but never read back to a browser. Over plain `http:` Seerr must be inside the network (`isInternalHost`, `server/config.ts`). `seerrClient.ts` is the one client: `SEERR_URL` only, no redirects, a time limit, a bounded answer, headers built from scratch, the acting Seerr user always named.
- **Who it acts as** (`actor.ts`): an id minted only by `viewerActor.ts` (the viewer's Jellyfin id matched to exactly one Seerr account by `userDirectory.ts`, which reads Seerr's user list at most once a minute) or `ownerActor.ts` (Seerr's owner, admin routes only). There is no default.
- **What a viewer may ask** (`viewerRules.ts`): an allowlist of method and path, typed and bounded queries, bodies rebuilt from known fields, other people's records cut to a name and a picture. `viewerRoutes.ts` serves it at `/wh-api/seerr/*`.
- **Access.** `accessViewerRoutes.ts` (ask, see, withdraw), `accessStore.ts` (one waiting ask per person, decided ones kept 30 days), `accessAdminRoutes.ts` (connection, test, asks, approve, decline, grant, events), `grantAccess.ts` (the only writes our server makes in Seerr: import from Jellyfin, add request permission), `personAccess.ts` and `personRoutes.ts` (the per-person switch), `connection.ts` (the check the admin page shows). `seerrStandIn.ts` is a stand-in Seerr; `tools/dev-stack/` runs these real routes inside `npm run dev` on the throwaway Jellyfin and the stand-in.
- **No-password list** (`server/noPasswordList.ts`): Jellyfin 12 no longer says which accounts have a password, so the sign-up and reset finish writes the person here before emptying theirs, and Request content refuses them until an administrator takes them off.

## Production server and proxy

### What it serves (`server/app.ts`)

Operators' guide: [deploy.md](deploy.md). `createApp(config)` builds a Hono app. Every response gets the security headers and is compressed. An optional access log (`ACCESS_LOG`) prints method, path, status and time, never the query string (it can carry tokens), and skips successful answers of the two endpoints that visible pages call every few seconds.

| Route | Behaviour |
|---|---|
| `GET /healthz` | `{"status":"ok"}` when `dist/index.html` is readable, else 503; never cached |
| `GET /config.json` | the runtime settings, never cached (below) |
| `/seerr-proxy`, `/seerr-proxy/*` | Seerr's pictures (below) |
| `/wh-api/...` | the routes of the features that are on; anything else a JSON 404 |
| everything else | static files (`server/static.ts`) |

**Static files.** Under `/assets/` (hashed names) cached a year as immutable, with a build-time Brotli or gzip copy sent when the browser accepts it; everything else, `index.html` included, revalidated with an ETag, so a redeploy shows on the next load. A path without an extension is an app route and gets `index.html`; a missing file with an extension is a 404. Dotfiles are never served; only GET and HEAD. The app must be served at the root of its own address: a sub-path is not supported. **The web app manifest**, `public/manifest.webmanifest` and `public/icons/` (192 and 512 px, a maskable 512 px, an Apple touch icon) are copied into `dist/` and linked from `index.html`, which makes the app installable; `tools/web-manifest.test.ts` and `server/server.test.ts` check them.

### `/config.json` and configuration (`server/config.ts`)

`buildClientConfig()` starts from `dist/config.json` and lets the environment win: `JELLYFIN_URL` becomes `serverUrl` (the app is locked to that server), `SERVER_NAME` `serverName`, and `seerrProxyPath` is `/seerr-proxy` when `SEERR_URL` is set and absent otherwise; the feature flags of the switches table are added. Settings change with a restart, not a rebuild. The general keys (the feature keys are in the switches table):

| Key | Default | Meaning |
|---|---|---|
| `JELLYFIN_URL` | none | the address browsers use to reach Jellyfin; unset, people type a server |
| `JELLYFIN_INTERNAL_URL` | `JELLYFIN_URL` | where this server reaches Jellyfin for its own routes |
| `SEERR_URL` | none | where this server reaches Seerr; unset, the picture proxy answers 404 |
| `SERVER_NAME` | none | name shown before the server answers |
| `PORT`, `HOST`, `DIST_DIR` | `8080`, `0.0.0.0`, `dist` beside the server | where to listen; the built app |
| `DATA_DIR` | none | the data folder of the features that keep state |
| `TRUST_PROXY` | on | believe `X-Forwarded-Proto`, `-Host`, `-For` from a reverse proxy |
| `HSTS` | on | `Strict-Transport-Security` on HTTPS requests |
| `CSP_EXTRA_ORIGINS` | none | more origins the app may connect to |
| `SEERR_TIMEOUT_SECONDS` | 30 | time limit of a call to Seerr |
| `ACCESS_LOG` | off | one log line per request |

### Security headers and the Content-Security-Policy (`server/security.ts`)

`buildCsp()`: scripts only from our origin plus `'wasm-unsafe-eval'` (jassub), no inline scripts; inline styles allowed (React `style` attributes); images, media, fonts and connections from our origin, `blob:` and `data:` where hls.js, the probe clips and subtitles need them, and Jellyfin; images also from the TMDB image host (Seerr artwork), `repo.jellyfin.org` (plugin catalogue) and `artworks.thetvdb.com` (calendar posters); workers from our origin and `blob:`; no plugins, no framing, forms only to our origin. **Jellyfin is narrowed** to its origin (and WebSocket form) when `JELLYFIN_URL` is set or `dist/config.json` names a `serverUrl`; without either the sources open to any `http:`/`https:` origin, because people may type any server. The voice model's download hosts are added to `connect-src` when the policy is narrowed. `/admin-plugin-host/` gets its own `PLUGIN_HOST_CSP`: inline scripts and `blob:` modules, `connect-src 'none'`, framing by the app only, and a `sandbox` directive that holds even in a tab of its own.

Other headers: `X-Content-Type-Options: nosniff`; `Referrer-Policy: no-referrer` (media and image URLs carry a token); `Permissions-Policy` with camera, geolocation, payment and USB off and `microphone=(self)` for voice search; `Cross-Origin-Opener-Policy: same-origin`; HSTS on HTTPS. A header a route set itself wins.

### The Seerr picture proxy, and why it is not an open proxy (`server/seerrProxy.ts`)

The app reaches Seerr's API only through `/wh-api/seerr`. The proxy at `/seerr-proxy` passes pictures only:

- **Fixed target, pictures only.** The target is `SEERR_URL`, read at start; only the path below the mount and the query are forwarded, and the result must stay on Seerr's origin and base path (`buildUpstreamUrl`). Only GET and HEAD under `/imageproxy/` and `/avatarproxy/`; everything else 404 or 405. Encoded dots, slashes, backslashes and NUL, `.` and `..` segments and `//` are refused (`resolveUpstreamPath`).
- **No credentials either way.** Cookies, Authorization and Jellyfin token headers are dropped going out; `Set-Cookie` is dropped coming back. A leftover `connect.sid` from the removed per-person sign-in is expired on any answer.
- **No redirects, no script.** Redirects are not followed; a `Location` is rewritten to stay under the mount. Every proxied answer gets `default-src 'none'; sandbox` and `nosniff`.
- **Limits.** The timeout covers the wait for response headers (504); an unreachable Seerr gives 502.
- **Development.** `vite.config.ts` proxies `/seerr-proxy` to `DEV_SEERR_URL` with the same path check (`checkedPicturePath`), GET only, without cookies or Authorization. There is no Jellyfin proxy: the browser talks to Jellyfin directly.

### Running it and the Docker image

- `npm start` runs `server/index.ts` with Node 24 against a `dist/` from `npm run build`. `npm run serve:build` bundles the server and its dependencies into `dist-server/index.js` (`server/vite.config.ts`). `server/index.ts` stops on SIGTERM and SIGINT, and, when started with an IPC channel, on a `shutdown` message or a lost channel (the Windows supervisor).
- **`Dockerfile`**: two stages on `node:24-alpine`. Build: copies `vendor/` and `tools/quiet-playwright.mjs` before `npm ci` (the install needs both), then `npx vite build` (so no type check) and `npm run serve:build`. Runtime: only `dist/`, the bundled `server.js` and the licence files; no `node_modules`; user `node`, port 8080, a health check on `/healthz`. `docker-compose.example.yml` shows a read-only container bound to `127.0.0.1` behind a reverse proxy.

### Windows-native hosting (`tools/windows/`)

The same bundled server, run on Windows without Docker; only who starts and watches it differs. Commands: [TOOLING.md](TOOLING.md); decisions T-100 to T-102.

- **Supervisor** (`supervise.mjs`, run from a copy in `dev/native/bin/` so a branch switch cannot change it): reads the `KEY=VALUE` configuration (`native-lib.mjs`, one parser for the scripts and the supervisor), runs the release's `server.js` hidden with an IPC channel, restarts after a crash with a back-off from 1 s doubling to 60 s (a run of 60 s resets it), writes size-capped rotating logs to `dev/native/logs/<port>/` and state to `dev/native/run/<port>/`. `stop.ps1` drops a stop request file; the supervisor sends `shutdown` over IPC and kills only after 8 s. A `hold` file keeps a deliberately stopped server down until `start.ps1`.
- **Releases** (`build-release.ps1`): folders in `dev/native/releases/<commit>/` built from `git archive`, so they never depend on the working tree; `current` and `previous` are pointer files. `update.ps1` switches, polls the health check and rolls back by itself; `rollback.ps1` goes to `previous`.
- **Starting.** `install-autostart.ps1` registers a scheduled task; `start.ps1` starts by hand; the tray app (`launcher/*.cs`, compiled by `package.ps1` with the .NET Framework's `csc.exe`) starts and watches the supervisor through the same files. `package-release.ps1` builds the Windows download zip; `parity.ps1` compares the native server with another copy request by request. `dev/native/` is in `.gitignore` and `.dockerignore`; the configuration is never committed (example: `server.example.env`), and scripts print which keys are set, never values.

## Testing

| Layer | Tool | Covers | Runs |
|---|---|---|---|
| Unit tests | Vitest | pure logic, the generators, our server's routes, guards over the code base | locally and in CI |
| End-to-end suite | Playwright Test | the running app in real browsers | locally, against throwaway Jellyfin servers |
| Screenshot crawler | Playwright | a picture and a health report of every scene | locally |
| Reference comparison | the crawler and an Android TV emulator | web next to TV pictures | locally |
| CI (`.github/workflows/ci.yml`) | GitHub Actions | `npm ci`, `typecheck`, `e2e:typecheck`, `test`, `lint`, `build`; a second job builds the Docker image without pushing; a newer push cancels the older run | every push and pull request to `main` |

The end-to-end suite and the crawler do not run in CI: they need a Jellyfin server and browsers. Commands are in [TOOLING.md](TOOLING.md).

### Unit tests

Vitest's configuration is the `test` block of `vite.config.ts`: files `src/**/*.test.{ts,tsx}`, `tools/**/*.test.ts` and `server/**/*.test.ts`, environment `node`; a file that needs a DOM opts into jsdom with a `@vitest-environment jsdom` comment. Tests sit next to the code. Some guard the code base as a whole, for example `tools/css-engine-baseline.test.ts`, `tools/hex-colours.test.ts`, `tools/privacy-scan.test.ts` and `tools/gen-code-map.test.ts`.

### The end-to-end suite (`e2e/`)

`e2e/README.md` is the guide. `playwright.config.ts` starts its own Vite dev server and drives the app against a throwaway Jellyfin; tests assert behaviour (addresses, focus, ARIA state, server state), not pixels.

- **Projects** (`playwright.config.ts`, profiles in `e2e/projects.ts`). A test runs only in the projects its tags name: `setup` (signs each project in once), `desktop` and `keyboard` (Chromium 1440x900; `keyboard` fails on any pointer event), `phone` (Chromium 390x844, touch), `writes` (changes server state and restores it), `admin` (the admin panel), `firefox` and `webkit` (`@engines` smoke subset), `iphone` (WebKit 390x844 with touch). `E2E_ENGINES_ALL=1` runs every desktop test in Firefox and WebKit and every phone test on the iPhone profile; `E2E_CHANNEL` runs the Chromium projects in an installed Edge or Chrome.
- **Isolation.** `E2E_PORT` gives a run its own dev-server port, Vite cache, output folder and device ids. `TESTSRV_INSTANCE=admin` selects the admin panel's own throwaway server. The suite refuses to point at a real server (`e2e/fixtures/env.ts`); `e2e/fixtures/sweep.ts` removes leftover test objects before and after a run.
- **Shared checks** (`e2e/fixtures/guard.ts`): a test fails on any console error, page error, failed request or HTTP status of 400 or more, except listed and explained exceptions. One retry, used only by the tests listed in `e2e/flaky.json` with an owner and a reason (`e2e/fixtures/flaky.ts`); any other first failure stands.
- **Nothing real is written.** Live TV writes are answered by the test; Seerr is answered in the browser by `tools/shots/seerrInBrowser.ts`, which refuses calls to the real Seerr; our own routes run in the dev server's stack (`tools/dev-stack/`, `e2e/fixtures/devStack.ts`). `e2e/global-setup.ts` renews the test server's Live TV guide when it runs out.
- **Motion and helpers.** Every test runs with reduced motion and a stylesheet that removes animations and transitions, so a pass says nothing about how motion looks; that is judged from recorded frames (T-62). In `e2e/fixtures/app.ts`, `touchDrag()` sends a real one-finger gesture through Chromium's debugging protocol (Chromium only) and `drawnText()` returns characters in drawn order, for right-to-left values. Every browser is headless and muted (`tools/quiet-playwright.mjs` enforces it).

### The screenshot crawler and the reference comparison

`tools/shots/README.md` is the guide. The crawler walks the scenes of `tools/shots/scenes.ts` (and `scenes/`) in the viewports and themes of `tools/shots/types.ts`, waits until each page has settled (network quiet, fonts and images loaded, nothing `aria-busy`, layout stable; no fixed sleeps), and writes pictures, a contact sheet and a health report (console errors, failed requests, horizontal overflow, broken images, redirects, settle timeouts). `--rtl` runs it in Hebrew, `--engine` in Firefox or WebKit. Scenes find controls by their text in the run's language through `uiText()` and `uiPattern()` (`tools/shots/uiText.ts`, read from the app's locale files; an unknown key throws), so `src` carries no markers for the crawler.

`tools/refshots/` runs the real Android TV app in a headless emulator against the throwaway server and saves reference pictures. `npm run shots:compare` crawls the scenes of `tools/shots/tvScenes.ts`: all `compareOnly`, in a 1920x1080 window with the interface scale at 160 % (root scale 2, so 1 dp is 2 pixels as in the reference), driven with real arrow keys from the page's own focus. `tools/shots/refmap.ts` pairs each reference picture with a scene, with a note where the web differs on purpose. There is no pixel diffing: a person compares. Open differences are listed in [history/parity-notes.md](history/parity-notes.md).
