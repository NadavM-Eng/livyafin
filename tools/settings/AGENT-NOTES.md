<!-- The settings developer's own notes: default settings for everyone, settings that follow the person, and the owner changing one person's settings; read first so the next session does not start cold. -->

# Settings developer: notes

Plan and the owner's answers: `docs/spec/settings/default-settings-research.md` (section 9). One-page build plan: the shared notes folder, `settings-plan-2026-12-09.md`.

## Model (built 2026-12-09)

- Portable vs device-only: `PREFERENCE_PORTABILITY` in `preferences.gen.ts`, from `DEVICE_ONLY_KEYS` in `tools/gen-preferences.ts` (47 device, 63 portable; the generator test counts them).
- Layers of a portable key, newest-wins: the person's own choice (`wholphin-web-mine`), a value the administrator set for them (`wholphin-web-managed`), a server default marked "everyone". Else a plain server default, else built-in. "Only on this device" beats all on that device. Pure rules: `src/api/settingsCatalog/layers.ts` (+ tests).
- Jellyfin display preferences, client `Wholphin Web`, one `CustomPrefs` key `wholphin-web` holding JSON. A write replaces the whole document: always read-change-write under the lock in `displayDocs.ts`.
- Browser storage: `wholphin.prefs.app.v1` device-only keys (and portable ones only while signed out); `wholphin.prefs.local.v1.<server:user>` portable keys pinned to this device; `wholphin.prefs.cache.v1.<server:user>` the last copies + pending changes; `wholphin.prefs.migrated.v1.<server:user>` once-only migration marker. The old `wholphin.prefs.user.v1.<server:user>` is moved and removed.
- Migration dates moved values `MIGRATED_AT` (1000 ms): anything in the account, set by the admin or given to everyone wins over them. First sync (`settleMigrated`): a key the account lacks goes up; a key it has is never overwritten (equal times keep what is there); a different value stays on this device as "only on this device". Nothing on screen changes at the switch-over (test: prefsSync.test.ts "first sync on an old browser").
- E2E: `localStorage['wholphin.prefs.sync']='off'` stops the sync (set by e2e/auth.setup.ts); e2e/global-setup.ts empties our docs of the e2e accounts at the start of each run (throwaway only).
- Sync: `src/stores/prefsSync.ts`, on sign-in and on return to the tab (30 s min), saves 800 ms after a change, retries every 30 s, saves at once when the tab is hidden.
- Settings rows: `PrefRowFrame` (mark + menu) → `PrefRowContext` → `ClickPreference` / `SliderPreference` show the mark and open the menu on right-click / long-press. Mark + own tooltip: `PrefMark`.

## Server (built 2026-12-09)

- `server/settings/` (routes + catalog + tests). `SETTINGS_DEFAULTS_ENABLED` (off unless set; needs absolute DATA_DIR) → `DATA_DIR/settings.json`, `/config.json` says `settingsDefaults: true`. A new catalog starts with the "Hebrew viewers" preset (`src/api/settingsCatalog/presets.ts`).
- GET `/wh-api/settings/defaults`: any signed-in user (qcPopup/userCheck.ts). `/admin/*`: adminCheck.ts. PUT/DELETE `/admin/defaults/:key` (`{ value, everyone }`), PUT/DELETE `/admin/presets/:id` (`{ name, prefs, jellyfin }`).

## Admin (built 2026-12-09)

- `src/features/admin/settingsDefaults/`: `/admin/users/settings` (DefaultsPage) and `/admin/users/:userId/settings` (PersonSettingsPage, `?apply=<preset>` opens the apply dialog). One person's page works without the server catalog (falls back to the built-in Hebrew preset, no defaults).
- Writes go straight to Jellyfin with the admin's token: the person's `wholphin-web-managed` doc (by `admin` or `preset:<id>`), their `wholphin-web-mine` doc only for "Clear their choice" / reset, and `POST /Users/Configuration?userId=` from a fresh GET.
- Mount points asked of the admin developer: `<DefaultSettingsLink />` on UsersPage, `<PersonSettingsPanel userId />` on UserPage.
- Strings: `src/i18n/extra/admin/{en,he}/settingsDefaults.json` (`web_admin_settings_*`); app side `web_pref_*` in `src/i18n/extra/{en,he}.json`.

## Testing

- Browser check: Vite dev with a scratch config proxying `/wh-api` and `/config.json` to `node server/index.ts` (PORT 5642, JELLYFIN_URL 8098, SETTINGS_DEFAULTS_ENABLED=1, DATA_DIR + empty DIST_DIR under `shots/out/settings/`); dev login `/dev/login?server=test-admin[&admin=1]`. Script and shots in `shots/out/settings/`. Clean up: restore the test user's 7 Jellyfin fields, drop our key from both docs, log out tokens.

## Switch (lead, 2026-12-09)

- `SETTINGS_SYNC_ENABLED` (off by default; SERVER_KEYS; /config.json `settingsSync`). Off: `syncEnabled()` false → the store runs the pre-sync `legacy*` code (app doc per browser, `user` scope per `server:user`), no migration, prefsSync idle, PrefRowFrame renders the row as is (no marks/menu), the admin person page shows only the Jellyfin panel + SyncOffNotice (and does not read the person's docs). Tests: src/stores/preferencesOff.test.tsx; the sync tests set `setAppConfig({ settingsSync: true })`.
- The Vite dev server and e2e have it off (public/config.json is `{}`).
- Reset preferences dialog: `web_reset_preferences_body` (HEAD's text) when off, `web_reset_preferences_body_synced` when on.

## State (2026-12-09, ~03:00)

- Built to the designer's ST-* boards; security READY for go-live; full report sent to the lead (shared notes: settings-report-2026-12-09.md). Uncommitted.
- Open for the owner: the one-time "settings now follow your account" notice (designed, not built); preset editor and head counts (left out).
- The row's "more" button is pointer/touch only (tabIndex -1, no data-focusable): the e2e keyboard walk across the first screen's two columns breaks otherwise.
- Admin pages checked in Hebrew and at 360 px (shots/out/settings/shots3, shots4); fixed: apply dialog stacks on narrow widths, languages named in the panel's language (useLanguageName.ts), names/values isolated in sentences (`isolate`), wrapping "Who gets…?" buttons, presets card sticky only when wide.
- Lead's decisions (2026-12-09): no one-time notice for now (design kept), no preset editor or head counts for now. The lead commits settings last; don't touch shared files (routes, nav, string files, server/app.ts) unless asked.
- Known, not mine: a tapped admin chip's tooltip (admin kit TipLayer) stays while scrolling on touch.

## Jellyfin 12.4 check (2026-12-11)

- `dev/local/settings-jf12/check.mjs <label>` (git-ignored): two devices + a new device + the admin, switch off → on, sync, "only on this device", a default, the Hebrew preset; cleans up and signs out. Run through `bash dev/local/jellyfin-12/run.sh jf12|jf1011 node …`; 8099 is the container `wholphin-web-test-jellyfin-12` (docker start/stop). 16/16 on 10.11.11 and 12.4.0.
- Seen: after switch-on a device's own screen is unchanged at its first sync, but a choice another device of the same person put up for a key this device never set follows on its next refresh (S5).
- Turning the switch off again after it was on (fixed 2026-12-11, `layered()` in preferences.ts): a person with the migrated marker keeps the layered store while off (cached copy + "only here" values, no network, no marks/menus); changes queue as dated pending ops that prefsSync saves when on again (newest wins). Reset-all text follows `prefsFollowAccount()`. Check: `dev/local/settings-jf12/wayback.mjs` (on, off, on again; 7/7 on 8097).
- `settings.json` is `{ version, data: { defaults, presets } }` (server/dataStore.ts).

## Admin sections and decoding keys (2026-12-11)

- `portableGroups()` follows `TOPICS` (topics.ts); a destination row stands for its page's rows (`PAGE_OF`); Live TV / Search / Now playing options follow. Profile and About have nothing to set for someone else; the calendar options have no titles.
- Portable since 2026-12-11: `webDecodeAudioInBrowser`, `assSubtitleMode`, `directPlayPgs` (66 portable / 43 device). Marker `wholphin.prefs.migrated.v1.<user>` is `true` (first move) or `2`; a `true` browser moves its app-doc values of those three once (`PORTABLE_SINCE_2`, at MIGRATED_AT).
- `decodeAv1` is not on the web since 2026-12-11 (owner): `CLASSIFICATION_OVERRIDES` in tools/gen-preferences.ts makes it android-only, so it lands in `ANDROID_ONLY_PREFERENCES`. Old stored values are dropped on read (ALL_KEYS / PORTABLE_KEYS / `isPortableKey` filters; test in preferencesLayers.test.ts). Its string `software_decoding_av1` stays: locales are generated from all of upstream's strings.xml. Sound in the browser is gated by `caps.browserDecode`.
- Pictures (final, 2026-12-11): `dev/local/settings-jf12/admin-shots/` (person/defaults, EN/HE, `menu-webDecodeAudioInBrowser-en.png`). The script also checks the person's own Settings: no AV1 row; "Only on this device" on the three; `Ac3Supported` only Reset. It waits for `[data-pref-id]` after each topic load (a fixed 2.5 s wait once missed the audio rows).

## One PIN pad (2026-12-12, owner d01)

- The PIN pad, key model, `usePinInput` and `SetPinFlow` live in `src/features/common/pin/` (the sign-in page's look). Settings' Profile protection opens the same `SetPinFlow` with `mode="change"` for "Change PIN". The sign-in "Enter PIN" check (`setup/PinEntryDialog.tsx`) stays in setup.
- On touch a new PIN is digits only; the arrow row shows while typing a current PIN that holds arrows (`hasArrowKeys`, flow test F10).
- Check script: `dev/local/pin-merge/run.mjs <spec:line>...` (warm Vite 5711, e2e desktop/keyboard/phone, pictures, sign-outs).

## Gotchas

- Python on this machine writes CRLF in text mode: use `newline=''` or the Edit tool.
- `npm run test` has other sessions' failures in flight (Quick Connect texts 2026-12-09): check `git status` before blaming yourself.
- Clock skew: a person's choice is stamped by their device's clock, a server default by our server's. A device whose clock runs behind can lose to a default set "now". Accepted.
- Admin CSS (since 233be92): `AdminType.module.css` is gone; compose `adm-primary` / `adm-secondary` / `adm-label` `from global` (`src/features/admin/ui/adminKit.css`) in the settingsDefaults stylesheets.
- Bundling (pass 2, 2026-12-12): a bundler puts a whole module in one chunk. The catalogue (`PREFERENCE_META`, `PREFERENCE_SCREENS`) lives in `stores/preferencesMeta.gen.ts`, which `stores/preferences.ts` must never re-export; the main chunk's check reads the slim `PREFERENCE_LIMITS` in `preferences.gen.ts`. `values.test.ts` holds the old rule and compares.
- Licence texts: `gen-licenses` writes each text once (`licenseTexts.gen.json`; entries carry `textId`). The License page loads them after the list. Running `gen:licenses` with `reference/wholphin` detached writes `"branch": "HEAD"` into `upstream.gen.json`: keep the committed one.
- The preferences store keeps its `values` object (and unchanged lists) when a recompose changes nothing; a whole-values subscriber (Settings page, the player's `SubtitleLayer`) renders only on a real change.
- Client name (2026-12-12): `CLIENT_NAME = APP_NAME` ("Livyafin"), applied after the security engineer's OK. Reviewed patch: the shared notes folder, `settings-livyafin-client-name.patch` (side-session-notes of the lead's session). Old devices keep "Wholphin Web" on the dashboard until each person signs in again; each open browser briefly shows two sessions after the deploy (Jellyfin keys sessions by app name + device id).
- Account dialogs (pass 2 row 12): `AccountDialog` (+ css) and `ChangePasswordDialog` live in `src/features/common/account/` (Settings › Profile and Requests' "Set a password" share them); `ChangeNameDialog`, `ChangePictureDialog` stay in settings.
- Vite 8.4 command lock (2026-12-12): `vite.kill()` on Windows leaves `node_modules/.vite-<port>/lock/*.json`; once Windows hands that PID to another process, the next Vite on that cache is refused ("Found another Vite dev process"). Local scripts remove their own lock dir after the kill.
