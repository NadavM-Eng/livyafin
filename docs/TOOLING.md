# Tooling

Every command, script, tool, environment key and working rule of the project, by topic: what exists now and how to run it.

Related: [README.md](README.md) (index), [ARCHITECTURE.md](ARCHITECTURE.md), [STATUS.md](STATUS.md), [deploy.md](deploy.md), [history/DECISIONS.md](history/DECISIONS.md), [CLAUDE.md](../CLAUDE.md) (working agreement). Tool READMEs: [e2e/README.md](../e2e/README.md), [tools/shots/README.md](../tools/shots/README.md), [tools/testserver/README.md](../tools/testserver/README.md), [tools/refshots/README.md](../tools/refshots/README.md), [android/README.md](../android/README.md). The text this page replaced is kept in [history/TOOLING-2026-12-14.md](history/TOOLING-2026-12-14.md).

Commands are written for a POSIX shell (Git Bash on Windows). Where an environment variable is set inline, the PowerShell form is given too.

## Overview

### Software

- **Node 24 and npm.** `.nvmrc` holds `24`; CI reads it.
- **Docker** for the throwaway test servers and the production image.
- **Playwright's browsers** (`npx playwright install chromium firefox webkit`) for the crawler and the end-to-end suite. Specs and scenes that play video use the installed **Microsoft Edge**, headless, for the licensed codecs.
- **The Android SDK** only for the emulators (`ANDROID_HOME` or `ANDROID_SDK_ROOT`; there is no default).
- **Python 3 with `fonttools` and `brotli`** only for `tools/gen-icon-font.mjs`.
- **PowerShell 5.1** and the .NET Framework compiler that ships with Windows, only for the Windows-native hosting.

### Ports

| Port | Used by |
|---|---|
| 5173 | `npm run dev` (fails if taken) |
| 5184 | the dev server the crawler starts (`--port` or `SHOTS_PORT`) |
| 5601 | the dev server the end-to-end suite starts (`E2E_PORT`); 5602 for a run against the admin test server |
| 5611 | the dev server of `tools/help/shots.mjs` |
| 5612 | the dev server of `tools/android/session.mjs` (`ANDROID_SESSION_PORT`) |
| 8097, 8098, 8099 | the throwaway test Jellyfins: default, admin, Jellyfin 12 |
| 8080 | the production server's default (`PORT`) |
| 5570 | the Android TV emulator's console (`adb` name `emulator-5570`) |
| 5584, 9333 | the phone emulator's console (`emulator-5584`) and Chrome's forwarded DevTools socket |

### Housekeeping files

- `.editorconfig` and `.gitattributes`: UTF-8, Unix line endings, two-space indent; Windows line endings for `.bat`, `.cmd`, `.ps1`; images, fonts, media and archives are binary.
- `.gitignore` keeps local material out: `node_modules`, `dist`, `dist-server`, `.env*`, `reference/`, `shots/out/`, `refshots/out/`, `e2e/.output/`, `dev/testserver/data/`, `dev/local/`, `dev/native/`, `.worktrees/`, `.agent-logs/`, `conversation*`, `progress.html`, `.claude/settings.local.json`, `docs/CODE-MAP.md`.
- `.oxlintrc.json` (lint) ignores `.worktrees/`, `reference/`, `dist/`, `shots/`, `refshots/`, `dev/testserver/data/`, `archive/`. `.dockerignore` keeps `.git`, `node_modules`, build output, env files, the upstream copy, pictures and test data out of the image.
- `archive/` holds removed code kept for reference (each folder has a README); nothing there is built, linted, type-checked or tested.

## npm scripts

All scripts are in `package.json`; run them from the repository root. Flags go after `--`, for example `npm run shots -- --list`. "Lock" means run it through the heavy-job lock (see "Working on a shared machine").

| Script | Runs | Use |
|---|---|---|
| `dev` | `vite` | The app on port 5173. |
| `build` | `tsc -b && vite build` | Production build into `dist/` (typechecks first). Lock. |
| `preview` | `vite preview` | Look at `dist/` without the production server (no dev sign-in, no Seerr proxy). |
| `typecheck` | `tsc -b` | Covers `src/`, `tools/`, `server/`, `vite.config.ts`; not `e2e/`. Lock when run alone. |
| `check` | `npm run typecheck && npm run lint && vitest run --changed --passWithNoTests` | The quick check while working: the unit tests that import a staged, modified or new file (other agents' uncommitted files included). Takes no lock. |
| `test` | `vitest run` | All unit tests. Lock. |
| `lint` | `oxlint` | Lint. Light. |
| `hooks` | `git config core.hooksPath .githooks` (through `node -e`) | Enables the pre-push privacy hook. Also run by `postinstall`. |
| `gen` | the four `gen:*` in order | After changing `docs/spec/`, the upstream checkout or dependencies. |
| `gen:tokens` | `node tools/gen-tokens.mjs` | After editing `docs/spec/design-tokens.json`. |
| `gen:strings` | `tsx tools/gen-strings.ts` | After updating the upstream checkout. |
| `gen:preferences` | `tsx tools/gen-preferences.ts` | After editing `docs/spec/preferences.json` or the generator's web-only list. |
| `gen:licenses` | `tsx tools/gen-licenses.ts` | After a production dependency changes. |
| `map` | `node tools/gen-code-map.mjs` | Writes `docs/CODE-MAP.md` (about two seconds). Light. |
| `shots` | `tsx tools/shots/cli.ts` | The screenshot crawler. Lock. |
| `shots:quick` | `… --theme PURPLE --viewport desktop,phone` | A smaller crawl. Lock. |
| `shots:compare` | `… --compare` | Web pictures next to the Android TV reference pictures. Lock. |
| `conversation` | `node tools/export-conversation.mjs` | Local Markdown copy of a working session. |
| `ts:up` / `ts:down` | `node tools/testserver/setup.mjs up` / `down` | Start (and wait for) or stop the throwaway test server. |
| `ts:reset` | `… setup.mjs reset` | Wipe its configuration and cache and provision again; media kept. |
| `ts:verify` | `… setup.mjs verify` | Read-only health checks. |
| `ts:guide` | `… setup.mjs guide` | A new Live TV guide when the current one runs out. |
| `ref:emu` | `node tools/refshots/emulator.mjs` | The Android TV emulator for reference pictures. Lock. |
| `ref:shots` | `node tools/refshots/capture.mjs` | Capture reference pictures. Lock. |
| `e2e` | `playwright test` | The whole end-to-end suite. Lock. |
| `e2e:desktop`, `e2e:keyboard`, `e2e:phone`, `e2e:writes` | `playwright test --project=<name>` | One project. Lock. |
| `e2e:flaky` | `playwright test --repeat-each=3 --retries=0 --grep-invert @writes` | Flake hunt: every test not tagged `@writes`, three times. Lock. |
| `e2e:typecheck` | `tsc -p e2e/tsconfig.json` | Typecheck the specs and `playwright.config.ts`. CI runs it. |
| `e2e:list` | `playwright test --list` | Which tests run in which project, without running them. |
| `start` | `node server/index.ts` | The production server from source (needs a built `dist/`). |
| `serve:build` | `vite build --config server/vite.config.ts` | The server as one file, `dist-server/index.js`. |
| `docker:build` | `docker build -t wholphin-web .` | The production image. Lock. |
| `docker:run` | `docker run --rm -p 8080:8080 -e JELLYFIN_URL wholphin-web` | Run the image, passing `JELLYFIN_URL` through. |
| `native:build` | `tools/windows/build-release.ps1` | A release of the production server from a commit into `dev/native/releases/`. Lock. |
| `native:start`, `native:stop`, `native:status` | `start.ps1`, `stop.ps1`, `status.ps1` | Run, stop (and hold stopped), or show the native server. |
| `native:update`, `native:rollback` | `update.ps1`, `rollback.ps1` | Switch to a clean build of the checked-out commit with a health check, or go back. |
| `native:parity` | `parity.ps1` | Compare the native server with another copy, request by request. |
| `native:package` | `package.ps1` | Build the tray app into `dev/native/bin/`. |
| `native:package-release` | `package-release.ps1` | Build the Windows download zip. Lock. |
| `native:tray` | `tray.ps1` | Send one command to the running tray app. |
| `postinstall` | `node tools/quiet-playwright.mjs && npm run hooks` | Runs after `npm install` and `npm ci`. |

All `native:*` scripts run `powershell -NoProfile -ExecutionPolicy Bypass -File tools/windows/<name>.ps1`.

Run directly, not through npm: `tools/heavy-lock.mjs`, `tools/privacy-scan.mjs`, `tools/low-priority.ps1`, `tools/archive-agent-logs.mjs`, `tools/gen-icons.mjs`, `tools/gen-icon-font.mjs`, the test server's media scripts, `tools/android/*`, `tools/help/*`, `tools/perf/*`, `tools/admin-probe/probe.mjs`, the Windows scripts without an npm script (`install-autostart.ps1`, `uninstall-autostart.ps1`), and the phone app's Gradle build.

## Working on a shared machine

The project is built on a machine someone is using at the same time. The guards below keep tests silent, invisible and light. [CLAUDE.md](../CLAUDE.md) ("Hard rules") makes them rules.

### The heavy-job lock (`tools/heavy-lock.mjs`)

```bash
node tools/heavy-lock.mjs run "<who>: <what>" -- <command> [args...]
node tools/heavy-lock.mjs status
```

- **Heavy jobs go through it:** browser tests (`npm run e2e`, single specs, the crawler, the Help pictures, the perf scripts), builds (`npm run build`, `docker:build`, `native:build`, `native:package-release`), the whole unit suite (`npm run test`), `npm run typecheck` on its own, and the emulators.
- **Light jobs need no lock:** `npm run check`, a few targeted unit files (`npx vitest run <files>`), `npm run map`, `npm run lint`.
- **One job at a time.** The second slot (a job beside a holder while the machine was idle, from 2026-12-13) was taken out on 2026-12-14 after a second crash of the same kind, with only one heavy job running (owner: "one task at a time").
- **First come, first served.** Waiters take a ticket in `dev/local/heavy-queue/`; only the head of the live queue may take the lock; a ticket whose waiter is gone is dropped. Waiting is quiet: one line when it starts, one when it gets the lock.
- **Stale holders** (process gone, or older than 45 minutes) are replaced. `status` lists the holders and the queue, and warns about a holder past 15 minutes.
- The lock is `dev/local/heavy.lock` (git-ignored). Added after the machine crashed under three heavy jobs at once ([history/DECISIONS.md](history/DECISIONS.md) O-100, T-130, T-141). `tools/heavy-queue.test.ts` covers the queue.

### Quiet test browsers and the write guard (`tools/quiet-playwright.mjs`)

The script patches the installed `playwright-core` in `node_modules` in three places:

1. every Chromium, Edge or Chrome that Playwright launches gets `--mute-audio`;
2. every launch, in all three engines, is forced headless, even when a script asks for `headless: false`;
3. **the write guard:** every browser context gets a page script that refuses non-GET requests to `/Users/…` and `/Sessions/…` sent by fetch, XHR or a beacon. Sign-in (`/Users/AuthenticateByName`, `/Users/AuthenticateWithQuickConnect`), sign-out (`/Sessions/Logout`), `/Sessions/Capabilities` and playback reports (`/Sessions/Playing…`) pass. A context that must write sets `globalThis.__wwAccountWrites = true` in an init script before it opens a page; in the end-to-end suite that is the `accountWrites` option, which only the `writes` and `admin` projects set. It came after a picture script renamed the throwaway test user. `tools/quiet-playwright.test.ts` covers it.

How it behaves:

- It runs on every `npm install` and `npm ci` (`postinstall`), is safe to repeat, and does nothing without Playwright. Each working copy has its own `node_modules` and needs its own patch. Never install with `--ignore-scripts`.
- `npm install <package>` does **not** run the project's `postinstall`. After any update that touches `@playwright/test` or `playwright-core`, run `node tools/quiet-playwright.mjs` by hand before any browser starts; every patch line must say `applied` or `already applied`.
- If Playwright's code changed so a patch no longer applies, it prints `launch code not recognized` and exits with an error, on purpose: fix the script before continuing.
- `WW_ALLOW_HEADED` set in the environment lets a script open a visible window. **Never set it on a machine someone is using**; it exists only for a manual session on a private machine.

Rules that go with it:

- Still write `headless: true` and `args: ['--mute-audio']` in every `launch()`; for Firefox, `firefoxUserPrefs: { 'media.volume_scale': '0.0' }`.
- For licensed codecs (H.264, AAC, HEVC) use the installed Edge or Chrome headless (`channel: 'msedge'` or `'chrome'`).
- What only works in a visible window (hardware HEVC decoding, for one) is recorded as "not testable headless"; no window is opened.
- Check audio in code (decoded bytes, a Web Audio analyser), never by listening.
- Never open `--ui`, `--headed`, `--debug`, `npx playwright show-trace` or `show-report` on the shared machine: they open windows.
- A picture or look script that signs in also types values that the form itself refuses (for example `a b!` as a name), so a slip can never save one.
- A script that signs in signs out at the end (`POST /Sessions/Logout`), so no session is left on the server's dashboard. The end-to-end teardown signs out its own devices.
- The patch covers Playwright only; the emulators are kept silent and windowless by their own start flags.

### Low-priority keeper (`tools/low-priority.ps1`)

`powershell -NoProfile -ExecutionPolicy Bypass -File tools/low-priority.ps1 [-Hours 8]`: every 20 seconds it sets the project tooling's processes to "below normal" priority, so foreground programs get the processor first. It matches `chrome-headless-shell`, `esbuild`, `rolldown`, `tsgo`, the emulator (`emulator`, `qemu-system-x86_64*`) and `adb` by name; `node.exe` whose command line names the project folder or `playwright`, `vite`, `vitest`, `tsc` or `oxlint`; and `msedge`, `chrome`, `firefox` started by Playwright. It leaves the live native server (anything run from `dev/native/`) and every other program alone. Windows only; it does not match Playwright's WebKit processes.

### One dev server each, on its own port, with its own cache

- **One dev server and one browser per agent at a time**; stop each when done; leave nothing running between steps.
- `npm run dev` uses 5173 with `strictPort`. Anyone else passes their own port. Two dev servers sharing Vite's dependency cache corrupt each other, so each extra one gets its own folder through `WW_VITE_CACHE`, by convention `node_modules/.vite-<port>`: `WW_VITE_CACHE=node_modules/.vite-5305 npx vite --port 5305 --strictPort` (PowerShell: `$env:WW_VITE_CACHE = "node_modules/.vite-5305"; npx vite --port 5305 --strictPort`).
- The crawler, the end-to-end suite, the Help pictures and the phone session set this for the servers they start. The crawler and the suite also warm a cold dev server with one request before the first page (`warmDevServer` in `tools/shots/devServer.ts`, 120 s limit), so the first sign-in does not time out on dependency pre-bundling.
- **Vite's command lock.** A running Vite writes `<its cache folder>/lock/*.json`, and refuses a second dev server, preview or build on the same cache. A Vite killed from a script on Windows leaves that file behind, and once Windows reuses the dead process number the next Vite on that cache is refused ("Found another Vite dev process for this project"). Scripts that stop Vite remove their own lock folder after the kill. Remove only the lock of your own port, and only when its process is gone. `--bypass-lock` overrides the check.

### Load and data rules

From [CLAUDE.md](../CLAUDE.md): play one video at a time, for seconds; end the playback session so the server stops transcoding; do codec-heavy work on a throwaway server (they are CPU-capped); keep transcodes on a real server to the minimum; stop an emulator whenever it is not in use; never run the full crawler, a Docker build or the whole suite more often than a task needs; never create anything that keeps writing data on its own, such as a Live TV recording or timer. Tests run against the throwaway servers, never the real Jellyfin (T-130). Stop only what you started: never take down a test server, dev server or emulator that another agent started.

### Worktrees

A git worktree is a second working folder of the repository on its own branch, under the git-ignored `.worktrees/`. It needs its own `.env.local` (a copy), its own `node_modules` (`npm ci`, which also applies the quiet-browser patch), and, if needed, a directory link to `reference/`:

```bash
git worktree add .worktrees/<name> -b <branch>
cp .env.local .worktrees/<name>/.env.local
cd .worktrees/<name> && npm ci
# Windows link (PowerShell): New-Item -ItemType Junction -Path .worktrees\<name>\reference -Target (Resolve-Path reference).Path
```

Inside a worktree: use its own port and cache; **never start, stop, reset or provision the test server from it** (the compose file mounts `dev/testserver/data/` by a relative path, so the container would lose its data and the script would write new credentials into the worktree's `.env.local`); `shots/out/` and `refshots/out/` are per checkout.

**Removing one: remove the links first.** On Windows `git worktree remove --force` deletes through a directory junction into the real folder; that once emptied `reference/` and `refshots/out/` of the main checkout.

```powershell
# 1. list every directory link inside the worktree; 3. run it again afterwards: it must print nothing
Get-ChildItem .worktrees\<name> -Recurse -Force -Directory -Attributes ReparsePoint | Select-Object FullName, LinkType, Target
# 2. remove each link itself (rmdir on a junction keeps the target)
cmd /c rmdir .worktrees\<name>\reference
# 4. keep what is worth keeping, then
git worktree remove .worktrees\<name>
git branch -d <branch>
```

On macOS or Linux: `find .worktrees/<name> -type l`, then `rm <link>` (never `rm -r`). Do not pass `--force` to get past a link. `Remove-Item -Recurse` can also follow a junction; use `rmdir`. Throwaway clean copies for checks (a release tree, for example) go under `shots/out/` with no junction or symlink at all: Node finds the main `node_modules` by walking up the folders. Do not use `git worktree` for such a scratch copy.

## Environment keys

### `.env.local`

`.env.local` sits in the repository root and is git-ignored. It holds local addresses and credentials. Never commit, print or paste its values. Tools read it with `tools/lib/env.ts` (Node's `util.parseEnv`, the same parser Vite uses, so a trailing `# comment` never ends up inside a value). Key names:

| Key | Written by | Read by | Purpose |
|---|---|---|---|
| `TESTSRV_URL`, `TESTSRV_API_KEY` | `tools/testserver/setup.mjs` | dev sign-in, dev stack, e2e, crawler, setup, admin probe | Address and API key of the default throwaway server (8097) |
| `TESTSRV_ADMIN_INSTANCE_URL`, `TESTSRV_ADMIN_INSTANCE_API_KEY` | `setup.mjs --instance admin` | the same tools, with `TESTSRV_INSTANCE=admin` or `?server=test-admin` | The admin throwaway server (8098) |
| `TESTSRV12_URL`, `TESTSRV12_API_KEY` | `setup.mjs --instance jf12` | `setup.mjs` and the admin probe with `--instance jf12` | The Jellyfin 12 throwaway server (8099); the e2e suite, the crawler and the dev sign-in do not select it |
| `TESTSRV_ADMIN_USER`, `TESTSRV_ADMIN_PASSWORD` | `setup.mjs` | `setup.mjs`, `/dev/login …&admin=1`, e2e global setup and `admin` project | The throwaway servers' administrator |
| `TESTSRV_USER`, `TESTSRV_PASSWORD` | `setup.mjs` | dev sign-in (and through it the crawler and every picture script), e2e, reference capture | The seeded test user |
| `TESTSRV_USER2`, `TESTSRV_PASSWORD2` | `setup.mjs` | e2e | A second test user with a parental limit and an avatar |
| `TEST_JELLYFIN_URL`, `TEST_JELLYFIN_USER`, `TEST_JELLYFIN_PASSWORD` | the maintainer | `/dev/login?server=real` and the crawler's `--server real`, both only with `WW_REAL_JELLYFIN=1` | A real Jellyfin and a limited, non-admin account on it. Read-only use. |
| `DEV_SEERR_URL` | the maintainer | `vite.config.ts` (the dev `/seerr-proxy`, pictures only); `tools/shots/seerrInBrowser.ts` (to refuse any call to it) | The local Seerr |
| `VITE_DEV_JELLYFIN_URL` | the maintainer | `tools/dev-stack/vite.ts` | The Jellyfin the dev app uses; the dev stack's opt-in is refused unless it is a throwaway server |
| `WW_REAL_JELLYFIN` | the maintainer (or the environment) | `tools/vite-dev-session.ts`, the crawler | `1` allows sign-in to the real Jellyfin; without it the tools use the throwaway server only (T-134) |

The `TESTSRV*` values are generated on the first provisioning of each instance (random passwords) and reused, also after `reset`; users and passwords are the same on every instance. `ts:up` and `ts:down` write nothing. A first day with only the throwaway server needs nothing written by hand.

### Variables read by tools

Set in the shell for one command, not in `.env.local`.

| Variable | Read by | Meaning |
|---|---|---|
| `TESTSRV_INSTANCE` | test server scripts and admin probe (`admin`, `jf12`); e2e, crawler and dev stack (`admin` only) | The admin (8098) or Jellyfin 12 (8099) server instead of the default (8097); the same as `--instance` |
| `E2E_PORT`, `E2E_RUN_ID`, `E2E_WORKERS` | e2e | Dev server port (5601; 5602 for the admin instance), run name for output folder and device ids (default: the port when not 5601), workers (4) |
| `E2E_CHANNEL` | e2e | `msedge` or `chrome`: the Chromium projects use that installed browser |
| `E2E_ENGINES_ALL` | e2e | Firefox and WebKit run every desktop test, the iPhone profile every phone test |
| `CI` | e2e | A stray `test.only` fails the run; a running dev server is not reused |
| `SHOTS_PORT` | crawler | Its dev server port (5184); same as `--port` |
| `MOTION_OUT`, `MOTION_SECONDS` | `tools/shots/scenes/admin-motion.ts` | Output folder under `shots/out/` and recording length (60 s) |
| `WW_VITE_CACHE` | `vite.config.ts` | Dependency cache folder (default `node_modules/.vite`) |
| `WW_BUILD_COMMIT`, `WW_BUILD_DATE` | `vite.config.ts` | Commit and date shown in Settings › About; set by `build-release.ps1`; otherwise a build asks git (`unknown` without it) and the dev server says `dev` |
| `WW_ALLOW_HEADED` | the quiet-playwright patch | Allows a visible window. **Never set it on a shared machine.** |
| `WW_NATIVE_HOME` | `tools/windows/*.ps1` | A separate home for the native scripts, to test them beside the live one |
| `ANDROID_HOME` (or `ANDROID_SDK_ROOT`) | emulator tools | The Android SDK; required |
| `ANDROID_SESSION_PORT`, `ANDROID_APP_URL` | `tools/android/session.mjs`, `walk.mjs` | The phone session's dev server port (5612) and the app's address on the phone |
| `UIDEBUG` | reference capture | Prints how the focus helper chooses its key presses |
| `PERF_APP_URL`, `PERF_JF_PUBLIC_URL`, `PERF_WAN`, `PERF_SLOW`, `LABEL`, `LEAK_CHECK`, `SNAPSHOT`, `NO_NET`, `DEPTH` | `tools/perf/` | See the performance engineer's notes |
| `HELP_DRAWINGS_DIR` | `tools/help/copy-drawings.mjs` | Where the designer's drawing code is read from |
| `PYTHON`, `PYTHONPATH` | `tools/gen-icon-font.mjs` | The Python to run (on Windows, the real `python.exe`, not the Store alias) |
| `CLAUDE_CONFIG_DIR` | `tools/export-conversation.mjs` | Where the Claude Code sessions are (default `~/.claude`) |
| `JELLYFIN_URL`, `SEERR_URL`, `PORT` and the rest | production server | See "Production server" |

## Generators

Each generator writes committed files, so the app builds without the upstream checkout. Re-run one only when its input changes; never edit a generated file by hand.

| Generator | Input | Output |
|---|---|---|
| `npm run gen:tokens` | `docs/spec/design-tokens.json` and a few fixed colours in the generator | `src/theme/tokens.css`, `typography.css`, `themes.gen.ts` |
| `npm run gen:strings` | upstream `strings.xml` under `reference/wholphin/app/src/main/res/values*/` | `src/i18n/locales/<lang>.json`, `src/i18n/locales/index.ts` |
| `npm run gen:preferences` | `docs/spec/preferences.json` and the `WEB_ONLY` list in the generator | `src/stores/preferences.gen.ts` (with `PREFERENCE_LIMITS`), `src/stores/preferencesMeta.gen.ts` (the whole settings catalogue) |
| `npm run gen:licenses` | `package-lock.json`, the installed production packages, the upstream checkout if present | `src/features/settings/licenses.gen.json`, `licenseTexts.gen.json` (each text once), `src/api/upstream.gen.json` |
| `node tools/gen-icons.mjs` | `tools/livyafin-icon.svg` | `public/favicon.ico`, `public/icons/*.png` (drawn by headless Chromium) |
| `node tools/gen-icon-font.mjs` | `src/theme/fonts/fa_solid_900.ttf`, `src/ui/icons/faCodepoints.ts` | `src/theme/fonts/wholphin-icons.woff2`, only the icons the code uses; run after adding an icon; needs Python |

- **Tokens.** Dark schemes only. The generator computes `--c-surface-1` and `--c-surface-3` with the Material elevation formula and writes fixed colours as `--fx-*`.
- **Strings.** Keys are the Android string names; `%1$s` becomes `{{p1}}`; plurals become i18next suffix keys; escapes, CDATA and entities are decoded; non-translatable strings stay in English; `fa_strings.xml` is skipped; "Wholphin" (and the translators' "Wholpin", "Wolphin") becomes "Livyafin" (O-152). Without the upstream checkout it warns and keeps the committed files. Web-only strings go by hand into `src/i18n/extra/en.json` with a `web_` prefix.
- **Preferences.** Keys are upstream ids in lower camel case without `Pref`/`Preference`; values in the unit the code uses. `src/stores/preferences.ts` must not re-export the catalogue file: the bundler would pull it into the first download.
- **Licenses.** Author names only (no e-mail or web address). Packages linked from `vendor/` are skipped. With `reference/` on a detached HEAD it writes `"branch": "HEAD"` into `upstream.gen.json`: keep the committed file then. [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md) is not generated: update it by hand when the list changes.
- **Tests.** `tools/gen-strings.test.ts`, `gen-preferences.test.ts`, `gen-licenses.test.ts` (author names) and `gen-icon-font.test.ts` (fails when the code uses an icon the committed font lacks) run with `npm run test`; `tools/web-manifest.test.ts` checks the manifest and icons against their files.

## Code map (`npm run map`)

`tools/gen-code-map.mjs` writes `docs/CODE-MAP.md`, the page that says which file is responsible for what a person sees or does. It is not stored in git (the owner's choice): write it when you need it. Hand-kept input lives in `tools/code-map/`: `intro.md`, `where.json` ("what you see" → files and the marker to look for) and `folders.json` (one line per folder). Read from the code on every run: the folder trees, every file of `src/` with the first sentence of its own top comment, the screens of `src/app/routes.tsx`, and the `data-*` markers. `node tools/gen-code-map.mjs --check` writes nothing and exits 1 when a hand-kept entry names a path that is gone; `npm run test` runs it (`tools/gen-code-map.test.ts`). Add a row to `where.json` when you add something a person can see.

## Dev server

`npm run dev` starts Vite on `http://localhost:5173` (`strictPort`). `vite.config.ts` sets:

- **Seerr pictures.** With `DEV_SEERR_URL`, `/seerr-proxy/*` forwards only GET requests for Seerr's picture paths, by production's own path check, without cookies or authorization. The app reaches Seerr's API only through the server's `/wh-api/seerr` routes.
- **Dev-only plugins** (never in a build): the dev sign-in helper, the dev stack, and one that answers page loads such as `/license` with the app instead of the repository's `LICENSE` file on a case-insensitive disk.
- **Cache and watching.** Cache folder from `WW_VITE_CACHE`; the dependency scan reads `index.html` only; the watcher ignores this checkout's `.worktrees/`, `reference/`, `dev/testserver/data/`, `refshots/`, `shots/out/`.
- **Units.** CSS is written in `px` (1 px = 1 Android dp); PostCSS turns it into `rem`; `1PX` is left alone.
- **Build.** Targets Chrome 119, Edge 119, Firefox 128 and Safari 16.4 (keep the "browser too old" check in `index.html` in step). The build writes `.br` and `.gz` copies of hashed assets where they save at least 10 percent.
- **Unit tests.** The Vitest settings live here too.

### Component gallery (`/dev/gallery`)

Dev only (absent from the production build): every component of the web kit (`src/ui/web`), the admin panel's own parts and the TV kit, grouped by kind and labelled with its kit and file, in all its states (default, hover, focus, pressed or on, mixed, disabled, error), in English or Hebrew. It needs no sign-in and no Jellyfin. `src/app/dev/gallery/forcedStates.ts` copies every `:hover`/`:focus`/`:active` rule so it also applies inside a cell marked `data-force`, so one plain screenshot shows every state. Design boards are built from it.

### Dev sign-in helper (`/dev/login`)

`tools/vite-dev-session.ts` answers `GET /__dev/session` in the dev server only. It re-reads `.env.local` on each request, signs in to the chosen Jellyfin server-side and returns the server address, server information, user and an access token. The password never reaches the browser or a log. `src/app/dev/DevLoginPage.tsx` at `/dev/login` stores the session and redirects.

| Query | Effect |
|---|---|
| none, or `?server=test` | The default throwaway server with `TESTSRV_USER` |
| `?server=test-admin` | The admin throwaway server (8098) |
| `&admin=1` | With either throwaway server: its administrator; refused for anything that is not a throwaway (loopback, 8097 to 8099) |
| `?server=real` | The real Jellyfin of `TEST_JELLYFIN_*`; refused unless `WW_REAL_JELLYFIN=1`, and logs a warning |
| `?next=/path` | Where to go afterwards (must start with `/`, not `//`) |
| `?deviceId=…&deviceName=…` | The token belongs to the browser's own device identity |
| `/__dev/session?probe=1` | Answers "is this our dev server?" without signing in |

Example: `http://localhost:5173/dev/login?server=test&next=/settings`. A missing key gives 404 naming the key (never the value); a refusal from Jellyfin gives 502.

### Dev stack (`tools/dev-stack/`)

In `npm run dev`, the server's real `/wh-api` routes (sign-up, the list of accounts without a password, Request content) run on the throwaway Jellyfin with an in-process Seerr stand-in. `GET /__dev/stack` opts a browser in (cookie `wh-dev-stack`; `?off=1` opts out); `POST /__dev/stack {op, …}` sets its state (`reset`, `add`, `approve`, `connection`, `person`, `noPassword`; the end-to-end helper is `e2e/fixtures/devStack.ts`). Only in `vite serve`, only for this machine; it reaches nothing but a throwaway Jellyfin and the stand-in, never a Seerr. The opt-in is refused unless `VITE_DEV_JELLYFIN_URL` names a throwaway server. Its few KB of data live under the dev server's cache and go when it closes. `tools/dev-stack/devStack.test.ts` guards that it stays out of production and off the network.

## Throwaway test servers

Disposable Jellyfins in Docker with a fixed library of test media, so that tests, pictures and measurements never write to a real server. [tools/testserver/README.md](../tools/testserver/README.md) is the full guide (libraries, image subtitles, media segments). The scripts are plain Node with no dependencies.

### Instances

| Instance | Port | Image | Container (compose file under `dev/testserver/`) | CPU cap | Who |
|---|---|---|---|---|---|
| `default` | 8097 | `jellyfin/jellyfin:10.11.11` | `wholphin-web-test-jellyfin` (`docker-compose.yml`) | 3 | the general suite, the crawler, the performance engineer |
| `admin` | 8098 | `jellyfin/jellyfin:10.11.11` | `wholphin-web-test-jellyfin-admin` (`docker-compose.admin.yml`) | 2 | the admin panel developer: nobody else restarts or changes it |
| `jf12` | 8099 | `jellyfin/jellyfin:12.4` | `wholphin-web-test-jellyfin-12` (`docker-compose.jf12.yml`) | 3 | Jellyfin 12 compatibility checks; shared, so never take it down unless you started it |

Every `setup.mjs` mode takes `--instance <name>` (or `TESTSRV_INSTANCE=<name>`); the npm scripts pass it through (`npm run ts:verify -- --instance admin`). Data of the default instance is in `dev/testserver/data/` (`config`, `cache`, `media`, `avatars`, git-ignored); the others keep their own configuration and cache under `data/admin/` and `data/jf12/` and mount the default instance's media read-only, so media is generated once. Every guard (dev sign-in, admin probe, e2e admin fixtures, dev stack) accepts only loopback ports 8097 to 8099. The e2e suite refuses an address on port 8096, a real Jellyfin's default. Check the CPU cap with `docker inspect <container> --format '{{.HostConfig.NanoCpus}}'`.

### Commands

| Command | Effect |
|---|---|
| `npm run ts:up` | `docker compose up -d`, then waits (up to three minutes) until `/System/Info/Public` answers and `/Users/Public` no longer answers 503 |
| `npm run ts:down` | Stops and removes the container; data stays |
| `npm run ts:reset` | Deletes `config` and `cache` (but `cache/gen`), restarts and provisions again; media and credentials kept. Use it when user data has drifted from the seed |
| `npm run ts:verify` | Read-only checks; PASS or FAIL per check, non-zero exit on a failure |
| `npm run ts:guide` | A new Live TV guide when the current one reaches less than two days ahead (`-- --force` regardless) |
| `node tools/testserver/setup.mjs [provision]` | Provision; safe to repeat |
| `node tools/testserver/setup.mjs status` / `rescan` | The container's status line / a library scan, waited for |
| `node tools/testserver/download-media.mjs [name...]` | The Blender open movies (about 1.5 GB of downloads); files over about 150 MB re-encoded to 720p H.264; arguments limit it to folders whose names contain them |
| `node tools/testserver/gen-media.mjs [group...]` | The synthetic media; groups `zoo`, `shows`, `music`, `photos`, `extras`, `livetv`, `segments`; existing files are skipped, so delete one to regenerate it |

Both media scripts run the container's ffmpeg through `docker exec`, so the container must be running. First time:

```bash
npm run ts:up
node tools/testserver/download-media.mjs
node tools/testserver/gen-media.mjs
node tools/testserver/setup.mjs
npm run ts:verify
```

Provisioning, in order: the setup wizard, an API key, the two test users, Quick Connect on, the Chapter Segments Provider plugin (pinned; 4.0.0.0 on 10.11, 5.0.0.0 on 12) and a restart, the libraries and a scan, Live TV (when the guide file exists), seeded watch state, collections and playlists, a movie and an episode in progress, the mixed-content library, cancelling any Live TV timer, the media segments, and three pre-made recording files (copies of a small clip) so the Recordings library has content.

### What is in it

Libraries: Movies (Blender open movies, online metadata), a Codec Zoo of synthetic clips that exercise each playback path (which one does what in which browser: [PLAYBACK_MATRIX.md](../src/features/playback/engine/PLAYBACK_MATRIX.md)), Shows (four synthetic series with specials, a missing and a future episode, and media segments on one season), Music (MP3, FLAC, M4A, a two-disc album, lyrics), Photos, Mixed Folders, Live TV (four channels from an M3U list and a generated XMLTV guide), collections and playlists. The image-subtitle clips (PGS, VobSub) are written by `tools/testserver/imgsubs.mjs`, because the container's ffmpeg has no PGS encoder; `tools/testserver/segments.mjs` adds the chapters that become intro and outro segments.

The Live TV guide (`tools/testserver/guide.mjs`) is dated: eight days of half-hour programmes from six hours before it was written. `ts:guide` copies a new one into the container and runs "Refresh Guide"; provisioning does the same; the e2e global setup renews it when under three hours remain.

`ts:verify` checks, as the test user (the timer check as administrator): every library lists items; the movies have posters and overviews; resume and Next Up have entries; playback information for H.264 and HEVC 10-bit; Quick Connect on; Live TV channels and a guide covering the next 24 hours; at least two collections and two playlists; each image-subtitle item has two bitmap tracks and selecting one makes the server choose burn-in; the segment episodes have exactly their segments; the recording folder is reported; **no Live TV timer exists**.

### Nothing is ever recorded

The test server's "live" channels are local files served as fast as a recorder reads them, so one recording timer once grew without limit and filled the disk. Since then: the setup script cancels any timer it finds, `ts:verify` fails on a timer, the crawler and the e2e suite answer every recording and timer request inside the test browser, and the rule for everyone is: never create a timer and never press Record, on any server.

### Known wrinkles

- The seeded user data drifts when many agents use the server for hours (watched marks, sessions, a stray user); crawls also move it (each crawl plays through Next Up). `npm run ts:reset`, then re-run what failed. After a crawl, `node tools/testserver/setup.mjs` restores a movie and an episode in progress.
- The first e2e run right after a reset can fail on the page guard: Jellyfin answers some image requests with 500 while it fills its image cache for the first time. Run again; the second run is clean.
- The data folder belongs to the checkout that created it (see "Worktrees").
- It cannot provide hardware transcoding, tuner hardware, an HDR display or cinema-mode intro clips.

## Screenshot crawler (`tools/shots/`)

Walks the web app with Playwright, takes a picture of every scene in each chosen window size and theme, and reports the health of each page. A scene is one named picture: a page, optionally after an interaction. [tools/shots/README.md](../tools/shots/README.md) has the details.

### Running

```bash
npm run shots                                  # every scene x 4 window sizes x 8 themes, on the throwaway server
npm run shots:quick                            # PURPLE, desktop and phone
npm run shots -- --scene home,item-movie --theme PURPLE --viewport desktop,phone --rtl
npm run shots -- --list                        # resolved scene list (needs the test server: ids are looked up)
```

Run it through the heavy lock. It starts its own dev server on 5184 (cache `node_modules/.vite-5184`) or reuses one there, signs in through `/dev/login`, and stops only what it started. Every engine runs headless and muted. A full run is large: narrow it with `--scene`, `--theme` and `--viewport`. Output: `shots/out/<run>/<viewport>/<theme>/<scene>.png`, a contact sheet `index.html`, a health report `report.html` (and `report.json`), `compare/index.html` in compare mode, and `shots/out/latest.json` naming the newest run; the HTML files open from disk.

### Flags

| Flag | Meaning |
|---|---|
| `--scene a,b*` | Names or `*` globs; a bare name also matches `name-*`. Several `--scene` flags do not add up: use one glob |
| `--viewport v,..` | `desktop` 1920x1080, `laptop` 1280x720, `tablet` 820x1180 touch, `phone` 390x844 touch (default: these four, or `all`); `wide` 1440x900, `admin` (1536, 1707, 2194 wide) and `narrow` (360) only when named |
| `--engine e` | `chromium` (default), `firefox`, `webkit` (phone and tablet as iPhone and iPad) |
| `--channel c` | `msedge` or `chrome` (installed, headless, muted, real codecs); `none` forces bundled Chromium; compare mode defaults to `msedge` |
| `--theme t,..` | `PURPLE BLUE GREEN ORANGE BOLD_BLUE OLED_BLACK RED BROWN` or `all` (default) |
| `--rtl` | Hebrew browser locale; the run name gets `-rtl` |
| `--server test\|real` | Which Jellyfin `/dev/login` uses; `real` needs `WW_REAL_JELLYFIN=1` and should always name read-only scenes with `--scene` (the player scenes play and report progress) |
| `--as user\|admin` | Sign in as the test user (default) or the throwaway server's administrator (admin scenes; needs `--server test`) |
| `--run name` | Output folder under `shots/out/` (default a timestamp) |
| `--strict`, `--strict-warnings` | Exit 1 on errors, or on errors and warnings |
| `--workers N` | Parallel browser contexts (4) |
| `--port N`, `--url http://host:port` | The dev server to start or reuse (5184 or `SHOTS_PORT`); with `--url` it only reuses |
| `--dpr N`, `--settle-ms N` | Device scale factor (1); per-picture limit for the page to settle (15000) |
| `--compare`, `--no-capture` | Compare mode; rebuild the sheet from `--run <name>` without new pictures |
| `--list`, `--help` | The scene list; the flag list |

### Scenes

- `tools/shots/scenes.ts` holds the app's scenes (every route in `src/app/routes.tsx` has at least one); `tools/shots/scenes/*.ts` the admin panel, calendar and Request content scenes; `tools/shots/tvScenes.ts` the TV-canvas reference states (compare only).
- Real items are looked up at run time; a scene whose data is missing is skipped and reported. `jf` in a scene is a read-only client: only `prepare` may click.
- Controls are found in the run's language through `uiText(ctx.lang, key)` and `uiPattern(…)` (`tools/shots/uiText.ts`), which read the app's own locale files: never by a literal English text, or the Hebrew run breaks.
- Recording and timer writes are always answered in the browser (`mockLiveTvWrites`); Quick Connect and the login-error scene answer locally; Discover and Request content are answered from invented fixtures (`tools/shots/seerrInBrowser.ts`, `requestFixtures.ts`), and any call that would reach a real Seerr is refused and recorded. The admin scenes (`adminScene.ts`) answer charts and key lists with invented data, so no real key appears in a picture.
- Home scenes wait for every row to load; a scene on `/play/...` ends its playback session afterwards.
- Scene options are in `tools/shots/types.ts` (`auth`, `state`, `servers`, `viewports`, `allow`, `allowEmpty`, `redirectsTo`, `fullPage`, `animations`, `extraWaitMs`, `waitFor`, `group`, `prefs`, `clock`, `compareOnly`).
- A picture is taken after two passes in which no request has been in flight for 350 ms, fonts are loaded, images decoded, nothing is busy and the layout is identical across two frames. Animations are off and reduced motion on unless a scene asks; the clock is frozen at 20:00; storage is reset before every scene. On Windows with display scaling, WebKit's window is enlarged so the page gets the requested CSS size.
- Health report: console errors and warnings, page errors, failed requests or status 400 and up, horizontal overflow, broken or zero-size images, unexpected redirects, settle timeouts, failed interaction steps, and a "No results" text where one is not expected.
- Unit tests: `tools/shots/args.test.ts`, `uiText.test.ts`. Known gap: the test guide's programmes all start on the hour and half hour and the crawl clock is frozen, so Home's "Watch live" row does not show in crawl pictures.

### Compare mode

`npm run shots:compare` crawls the scenes named in `tools/shots/refmap.ts` (desktop, PURPLE, headless Edge unless told otherwise) and writes a sheet with the Android TV picture on the left and the web picture on the right; there is no pixel diff. The web side is a TV canvas: 1920x1080 with the interface scale at 160 %, so 1 dp is 2 pixels on both sides. `refmap.ts` is a table of `{ ref, scene, note }`, one line per reference picture; notes record what cannot match on purpose. A pair with a missing reference file shows a "missing" box. What the comparison pass found is in [history/parity-notes.md](history/parity-notes.md).

### Admin panel pictures

```bash
TESTSRV_INSTANCE=admin npx tsx tools/shots/cli.ts --as admin --scene 'admin-overview*' --theme PURPLE --viewport admin,desktop,wide,phone,narrow --channel msedge
# PowerShell: $env:TESTSRV_INSTANCE = "admin"; npx tsx tools/shots/cli.ts --as admin …
```

`admin-audit-*` scenes write the measured offsets of the page's parts to `shots/out/admin-audit/<viewport>.json`; `admin-scrolled-*` show every admin page scrolled; `admin-motion-*` record frames of moving parts at normal speed (`MOTION_OUT`, `MOTION_SECONDS`).

## Android TV reference capture (`tools/refshots/`)

Runs the official Wholphin app in an Android TV emulator, drives it with remote-control keys over `adb`, and saves 1920x1080 pictures at 320 dpi (the 960x540 dp TV canvas) with a `manifest.json` (file, description, keys, focused element, visible texts). [tools/refshots/README.md](../tools/refshots/README.md) has the details. Run it through the heavy lock; the emulator takes about 2 GB of memory, so stop it when not capturing.

```bash
gh release download -R damontecres/Wholphin --pattern "Wholphin-x86_64.apk" -D refshots/out/apk   # once
npm run ref:emu -- create                   # the virtual device wholphin_tv; stops if the system image is missing
npm run ref:emu -- create --download-image  # also downloads the image (about 1.5 GB): only after the owner's yes
npm run ref:emu -- start                    # always -no-window -no-audio; waits for boot; animations off (--wipe: wiped data)
npm run ref:emu -- install                  # the app package
npm run ref:emu -- status                   # JSON: acceleration, device, boot, resolution, app version
npm run ref:emu -- stop
npm run ref:shots                           # every scene (starts the emulator if needed); a failing scene is logged and skipped
npm run ref:shots -- --scene movie-detail,home
npm run ref:shots -- --list
```

- Needs the SDK (`cmdline-tools`, `emulator`, `platform-tools`), hardware acceleration (`create` refuses without it), and the default throwaway server on 8097 (the host is `10.0.2.2` inside the emulator). Never point the emulator at a real server.
- Signs in by Quick Connect: the `setup` scene reads the code on screen and approves it from the host through the API as the test user; no password is typed into the app.
- Output in `refshots/out/` (git-ignored): `<nn>-<scene>[-<suffix>].png`, `_fail-<scene>.png` for a failure, skips and failures in the manifest. Re-running a scene replaces its pictures.
- Adding a scene: append to `tools/refshots/scenes.mjs`, never insert (file numbers follow the order). Helpers: `openDrawer`, `tab`, `focus`, `press('down*3', 'long:enter', 'text:abc', 'wait:500')`, `shot`, `select`, `waitFor`, `has`, `toolbar(i)`, `back(n)`, `scrollThrough`, `get(path)` (read-only API as the test user), `skip(reason)`; `c.fast = true` around playback. By hand: `node tools/refshots/adbui.mjs dump|texts|focus|key down|go "Label"|shot out.png`. Add the web state to `tools/shots/tvScenes.ts` and a line to `tools/shots/refmap.ts`.
- Unstable spots: the accessibility tree lags the focus by up to a second; the drawer is walked by counting entries (changing the test libraries changes the counts); player controls hide after five seconds; a server restart or rescan mid-capture drops the app to the server list; the `themes` scene leaves its theme stored if it stops half way.

## Android emulators (`tools/android/`)

For the Android usage engineer (O-70, T-92). Its notes, `tools/android/AGENT-NOTES.md`, are the full procedure.

- **The phone.** A virtual phone `wholphin_phone` (Android 17, Chrome) made from a system image already installed on the machine, kept in the git-ignored `shots/out/android/avd/`, about 1.4 GB. No window, no sound, no RAM snapshot file. `ANDROID_HOME` must be set; in Git Bash also `MSYS_NO_PATHCONV=1`.
- **Scripts.** `emulator.mjs create|start|stop|status|prep` (installing a system image is a download: ask the owner first; `stop` removes `snapshots/`), `session.mjs <scenario.mjs>...` (starts the emulator and its own dev server on `ANDROID_SESSION_PORT`, 5612, runs each scenario, stops both), `phone.mjs` (`tap`, `longPress`, `swipe`, `scrollBy`, `backGesture`, `back`, `type`, `pinch`, `rotate`, `shot`, `facts`: real touch through adb, the page read over Chrome's DevTools socket), `walk.mjs [label]` (photographs the main screens into `shots/out/android/walk-<label>/`), `common.mjs`, and `sdk.mjs` (`startEmulator`, `stopEmulator`, shared with the TV tools).

```bash
node tools/heavy-lock.mjs run "android: walk" -- node tools/android/session.mjs tools/android/walk.mjs
```

- **The app on the phone.** `adb reverse` makes `http://localhost:<port>` reach the dev server, a secure context like HTTPS. Only the throwaway server is used. Stop the emulator and the dev server at the end of every task.
- **The TV in a WebView.** The TV app plan uses the reference tool's `wholphin_tv` device with a throwaway WebView shell; its scripts live in the git-ignored `shots/out/android/`, always started through the heavy lock (notes, "The TV"; plan in `docs/spec/tv/android-tv-app-plan.md`).
- **Limits.** No hardware video decoder, no internet, no real fullscreen judgement; installing to the home screen, the edge Back gesture, real touch latency and iOS are not tested.

### The phone app (`android/`)

```bash
cd android && ./gradlew assembleDebug     # -> android/app/build/outputs/apk/debug/app-debug.apk
```

Needs JDK 17 or newer and the Android SDK (platform 36, build-tools 36.0.0), with `ANDROID_HOME` or `sdk.dir` in a git-ignored `local.properties`. The first build downloads Gradle and its libraries. [android/README.md](../android/README.md) covers installing it on the emulator, `adb reverse` and the bridge stub (T-142).

## Unit tests

`npm run test` runs Vitest once in Node over `src/**/*.test.ts(x)`, `tools/**/*.test.ts` and `server/**/*.test.ts`; a file that needs a document says `// @vitest-environment jsdom`. Settings: the `test` block of `vite.config.ts`. One file: `npx vitest run src/lib/some.test.ts`. No unit test needs a Jellyfin, a browser or Docker.

Guard tests over the whole tree:

| Test | Guards |
|---|---|
| `tools/css-engine-baseline.test.ts` | No `:dir()` (unknown to Chrome 119) and no `text-box` outside the kit helper (unknown to Firefox 128) in any stylesheet |
| `tools/hex-colours.test.ts` | No hex colour in a component's CSS or TSX outside `src/theme`, but for listed exceptions with reasons |
| `tools/layers.test.ts` | `src/api`, `lib`, `ui`, `stores` import no feature; a feature reaches another only through `features/common` or `src/app` (listed exceptions) |
| `tools/page-backdrop.test.ts` | Every page under the app shell sets or clears its backdrop (T-121) |
| `tools/web-manifest.test.ts` | The web app manifest and icons match their files, `index.html` and the theme |
| `tools/gen-code-map.test.ts` | `tools/code-map/` names only files that exist |
| `tools/e2e-flaky.test.ts` | Every entry of `e2e/flaky.json` names an existing spec and test, an owner, a reason and a date |
| `tools/privacy-scan.test.ts`, `tools/quiet-playwright.test.ts`, `tools/heavy-queue.test.ts` | The privacy scan, the write guard, the lock's queue |

Two tests switch on Node's garbage collector at run time to prove an old element is released (`src/app/shell/shellFocus.test.ts`, `src/ui/lib/inputModality.test.ts`; T-117). The production server's tests start it against a fake upstream.

## End-to-end suite (`e2e/`)

Playwright Test drives the real app, served by a dev server, against the **throwaway test server**, and asserts behaviour (addresses, focus, accessibility state, server state), never pixels. [e2e/README.md](../e2e/README.md) is the full guide with the conventions and the coverage table. Every run goes through the heavy lock.

### Running

```bash
npx playwright install chromium firefox webkit   # once
npm run ts:up                                    # the test server must be up and seeded
npm run e2e                                      # every project
npm run e2e:desktop                              # one project; also e2e:keyboard, e2e:phone, e2e:writes
npx playwright test e2e/specs/home.spec.ts -g "arrow keys"   # one test
E2E_ENGINES_ALL=1 npx playwright test --project=firefox --project=webkit --project=iphone
E2E_CHANNEL=msedge npm run e2e:desktop
TESTSRV_INSTANCE=admin npx playwright test --project=admin --workers=1   # the admin specs on 8098 (dev server 5602)
# PowerShell: $env:E2E_ENGINES_ALL = "1"; …   $env:E2E_CHANNEL = "msedge"; …   $env:TESTSRV_INSTANCE = "admin"; …
```

What a run does: `e2e/global-setup.ts` checks that the test server answers, is provisioned, lets both users sign in and has resume points, Next Up, libraries and Quick Connect (or stops with a hint), sweeps leftover `wholphin-e2e-*` objects, renews a short guide and warms the dev server; Playwright starts a dev server on 5601 (cache `node_modules/.vite-5601`) or reuses one; the `setup` project signs each project in once through `/dev/login`; the projects run with 4 workers. `e2e/global-teardown.ts` sweeps again and signs out the run's devices.

Specs that play video launch the installed Edge headless (`channel: 'msedge'`), for the licensed codecs.

### Projects and tags

A test runs only in the projects its tags name.

| Project | Tag | Browser |
|---|---|---|
| `setup` | none | Signs in each project's session; every project depends on it |
| `desktop` | `@desktop` | Chromium 1440x900 |
| `keyboard` | `@keyboard` | Chromium 1440x900; any pointer event fails the test |
| `phone` | `@phone` | Chromium 390x844, touch, mobile identity |
| `writes` | `@writes` | Chromium 1440x900, own session; tests that change server state (they snapshot and restore what they touch) |
| `admin` | `@admin` | Chromium 1440x900, signed in as the throwaway administrator; one test at a time across workers (`e2e/fixtures/adminLock.ts`); objects named `wholphin-e2e-*`; what cannot be undone is mocked |
| `firefox`, `webkit` | `@engines` | A smoke subset; with `E2E_ENGINES_ALL`, every `@desktop` test |
| `iphone` | `@iphone` | WebKit 390x844, touch; with `E2E_ENGINES_ALL`, every `@phone` test |

`E2E_CHANNEL` changes the Chromium projects only.

### Defaults and the flaky list

- Headless and muted, English, UTC, reduced motion, and a stylesheet (`style[data-e2e="no-animation"]`) that removes every animation.
- **Any console error, page error, failed request or response of 400 or higher fails the test** (`e2e/fixtures/guard.ts`; exceptions listed there with reasons, or allowed in one test).
- **The known flaky tests are a named list, and only they get a retry.** `e2e/flaky.json` lists each with spec, title (`*` for every test of the spec), owner, reason and date. `playwright.config.ts` sets `retries: 1`, and `e2e/fixtures/flaky.ts` ends every other test's retry at once, so any failure off the list fails the run. The owner removes the entry with the fix; `tools/e2e-flaky.test.ts` keeps the entries valid. `npm run e2e:flaky` runs with `--retries=0`. A test that failed only because the machine was busy may be run again (the owner's rule).
- Output in the git-ignored `e2e/.output/` (`<run>/` for a run with its own id): `auth/`, `test-results/` (trace, screenshot, error context of each failure), `report/`. Traces record what a test typed, test passwords included: keep them local.
- The one test sign-in is `signInAs()` in `e2e/fixtures/api.ts`. `e2e/auth.setup.ts` sets `localStorage['wholphin.prefs.sync'] = 'off'`, and the global setup empties the e2e accounts' synced settings (throwaway server only).

### Two runs at once

Two runs must not share a port or device ids (a second sign-in with the same device id revokes the first run's token): `E2E_PORT=5701 npm run e2e` (PowerShell: `$env:E2E_PORT = "5701"; npm run e2e`). A port other than 5601, or `E2E_RUN_ID`, gives a run its own output folder and device ids (`wholphin-e2e-<run>-<project>`).
### Rules and helpers

- The suite refuses a test-server address on port 8096; admin writes and the sweep refuse anything but loopback 8097 to 8099. No test uses the real Jellyfin or Seerr: Request content is answered inside the browser (`tools/shots/seerrInBrowser.ts`), and every Live TV recording or timer request is answered locally and asserted unsent.
- Run the release's end-to-end tests from a clean copy of the release commit, never from the shared working tree: the dev server serves whatever is in the tree, and a change landing mid-run fails tests.
- **Touch.** `app.touchDrag(from, to, { steps, holdMs })` (`e2e/fixtures/app.ts`) sends a real one-finger gesture through Chromium's DevTools protocol, so the browser decides whether it pans; Chromium only, so such tests are `@phone`. Firefox and WebKit tests dispatch touch pointer events and assert `touch-action`. `app.drawnText(locator)` returns characters in the order they are drawn, for right-to-left checks.
- **Dialogs and menus.** A web-kit dialog carries `data-web-dialog` (with a name as its value, and a `data-<name>` attribute, when the caller passes `marker`), its button row `data-web-dialog-buttons` and its × `data-web-dialog-close`. Menu rows are found by role: `menuitem` for an action, `menuitemradio` for one choice of a set, `menuitemcheckbox` for one of several (both with `aria-checked`). A chooser opened by a finger is the TV list, whose rows are plain `menuitem`, so a spec that runs on both kinds of device asks for `menuitemradio` or `menuitem`.
- **Real scrollbars.** `grid-stability.spec.ts` starts its own browser with `ignoreDefaultArgs: ['--hide-scrollbars']`, still headless and muted.
- **`window.__playback`.** In a development build the playback engine publishes itself and its store under that name (`src/features/playback/engine/engine.ts`); player specs use it to set states a test item lacks. A state set this way is a stand-in.
- **Judging motion** (T-62). A passing test says nothing about how an animation looks. Before an animated change is shown to the owner, look at it in recorded screencast frames at normal speed: in a headless page remove the `style[data-e2e="no-animation"]` element and call `page.emulateMedia({ reducedMotion: 'no-preference' })`. `test.use({ reducedMotion: 'no-preference' })` alone leaves the stylesheet in place.
- `npm run e2e:flaky` repeats `playback-engines.spec.ts`, which reports progress and which the e2e README says not to repeat with `--repeat-each`.

## Help guide pictures (`tools/help/`)

```bash
node tools/heavy-lock.mjs run "help: guide screenshots" -- node tools/help/shots.mjs [--lang he,en] [--guide <id>]
node tools/heavy-lock.mjs run "help: guide pictures" -- node tools/help/export.mjs [--lang he,en] [--guide <id>]
```

`shots.mjs` takes the Help guides' screenshots on a phone-sized page in headless Edge from the default throwaway server, with its own dev server on 5611, records each step's tap spot in `src/features/help/shots.gen.json`, and signs out at the end; scenes in `scenes.mjs`. Steps no real screen can show use the designer's drawings (`drawn-screens.mjs`; `copy-drawings.mjs` refreshes them, from `HELP_DRAWINGS_DIR`). `seerr-stage.mjs` runs the server's Request content routes against the Seerr stand-in with invented films, never the real Seerr. `export.mjs` draws each guide as one 1080x1350 picture per step into the git-ignored `shots/out/help/`; guides with a missing picture are skipped and named.

## Performance tools (`tools/perf/`)

The performance engineer (O-77, T-105) keeps `tools/perf/AGENT-NOTES.md`: how each area is measured, the baselines and what is unmeasured (older notes in `AGENT-NOTES-archive.md`). The scripts run through the heavy lock, use the throwaway server for anything that talks to Jellyfin, and write to the git-ignored `shots/out/perf/`.

| Script | Measures |
|---|---|
| `startup.mjs` | Start-up waterfall of one page (cold or warm), first paint, first card, settle |
| `load.mjs` | Cold and warm loads of six pages, for this app or the official Jellyfin web client |
| `browse.mjs` | CPU, GPU and memory while resting, scrolling and browsing (`LEAK_CHECK` minutes; `SNAPSHOT` for heap snapshots) |
| `leakhunt.mjs`, `heapdiff.mjs` | Pages that leave parts behind; what grew between two heap snapshots and what retains it (`DEPTH`) |
| `pictures.mjs <label> [w] [h] [dpr] [page] [mobile]` | Every picture request and each card picture's pixels against its device pixels |
| `playback.mjs` | A few seconds each of direct play, a transcode and ASS subtitles; every session is stopped |
| `live.mjs` | Live updates: socket cost, a change from another device, a hidden tab, a library scan |
| `server.mjs` | The native production server at rest and under a burst of cold loads |
| `privacy.mjs` | Every host contacted, what Jellyfin receives, every cookie and storage key |
| `wanproxy.mjs` | Local HTTPS and HTTP/2 proxies that add a round trip (`PERF_WAN`); `PERF_SLOW="/path=ms,..."` adds server time. In Git Bash start it with `MSYS_NO_PATHCONV=1` |
| `ids.mjs`, `lib.mjs` | Test-server ids into `ids.json`; shared helpers (`PERF_APP_URL`, `PERF_JF_PUBLIC_URL`) |
| `build-variant.ps1 -Name <n> [-Ref] [-Patch]`, `sample.ps1 -RootPid -Out` | A before/after test release in the engineer's own native home (never `dev/native`); a process tree sampled once a second into a CSV |

Tools use fixed device ids so their sessions can be found and removed: `wholphin-e2e-<run>-<project>`, `wholphin-shots-<port>`, `wholphin-perf-*` (T-134).

## Admin panel tools

- `node tools/admin-probe/probe.mjs [--instance admin|jf12]` probes a throwaway server for transport and API facts and prints a scrubbed report (results in `docs/spec/admin/probe-results.md`). It refuses any other server, never prints credentials, reverts every write and names what it creates `wholphin-e2e-*`.
- Pictures: see "Admin panel pictures" above. `/dev/plugin-host` (development server only) is the plugin host's test page, which also loads a hostile page; `e2e/specs/admin-plugin-host.spec.ts` runs it under the real header policy. `tools/admin/PLUGIN-HOST.md` describes the host and its threat model.
- Notes: `tools/admin/AGENT-NOTES.md`, `tools/admin/RESEARCH-PLUGINS-AND-REMAINING.md`, `tools/design/AGENT-NOTES.md` (design decisions), `tools/settings/AGENT-NOTES.md` (the settings model), `src/features/admin/api/README.md` (the data layer). The rejected first mockup's content inventory is `docs/spec/admin/mockup/`.

## Production server

The app is a static single-page app. `server/` (Hono on Node) serves it, publishes `/config.json`, passes Seerr pictures, and hosts the optional `/wh-api` routes; the browser talks to Jellyfin directly. [deploy.md](deploy.md) is the deployment guide (Docker, Node, Caddy and nginx, HTTPS, updating).

| Piece | Role |
|---|---|
| `server/index.ts`, `config.ts` | Start-up and clean stop; reads and validates the settings (a bad value stops the server with a message naming the variable) |
| `server/app.ts` | `GET /healthz` (503 when the build is missing), `GET /config.json`, `/seerr-proxy`, `/wh-api/*` (sign-up, Seerr access, settings, sign-in pop-up and QR; each group off until its switch is set), static files |
| `server/seerrProxy.ts` | Seerr's pictures only, GET and HEAD, without cookies; expires a leftover Seerr session cookie |
| `server/security.ts`, `static.ts` | Content-Security-Policy and other headers (narrowed to a preset Jellyfin); `dist/` with year-long caching under `/assets/`, the best precompressed copy the browser accepts, and `index.html` for in-app paths |
| `server/vite.config.ts` | Bundles the server into `dist-server/index.js` |
| `Dockerfile` | Two stages on `node:24-alpine`; the runtime stage holds `dist/` and one server file, runs as `node`, exposes 8080, health check on `/healthz`. It copies `tools/quiet-playwright.mjs` before `npm ci` because `postinstall` needs it. It does not typecheck, lint or test |
| `docker-compose.example.yml` | Copy to `docker-compose.yml`, edit, `docker compose up -d --build` |

### Settings

All settings are environment variables, read at start (a change needs a restart, not a rebuild). On/off values accept `1`, `true`, `yes`, `on`. [deploy.md](deploy.md) explains the base ones; the full list is here.

| Variable | Default | Meaning |
|---|---|---|
| `JELLYFIN_URL` | unset | The address a user's browser uses for Jellyfin; when set, the app is locked to it and the security policy narrowed |
| `SEERR_URL` | unset | Where this server reaches Seerr (may be internal); unset, no Seerr |
| `SERVER_NAME` | unset | Name shown until Jellyfin answers |
| `PORT`, `HOST` | `8080`, `0.0.0.0` | Where to listen |
| `TRUST_PROXY` | `true` | Believe `X-Forwarded-*` from a reverse proxy; `false` when exposed directly |
| `HSTS` | `true` | `Strict-Transport-Security` on HTTPS requests |
| `CSP_EXTRA_ORIGINS` | empty | Extra origins the app may connect to (space or comma separated) |
| `SEERR_TIMEOUT_SECONDS` | `30` | Time limit of a call to Seerr |
| `ACCESS_LOG` | `false` | One line per request, never query strings |
| `DIST_DIR` | `dist` next to `server/` (`/app/dist` in the image) | The built app |
| `DATA_DIR` | unset | Absolute folder for the server's own data; needed by sign-up, Seerr access and settings defaults |
| `JELLYFIN_INTERNAL_URL` | `JELLYFIN_URL` | Where this server asks Jellyfin who someone is |
| `SIGNUP_ENABLED`, `SIGNUP_SECRET`, `SIGNUP_PUBLIC_URL` | off | Sign-up with approval and password resets (O-90, O-91); the secret (at least 32 bytes) seals one-time passwords, tickets and the Seerr key and is kept with the other settings (for example `server.env`), never in `DATA_DIR`; the public URL is required |
| `SEERR_SERVER_MODE`, `SEERR_API_KEY` | off | Request content without a Seerr sign-in; needs `SEERR_URL` over HTTPS or inside the network, and the key or `SIGNUP_SECRET` (a key set in the admin panel is kept sealed) |
| `SETTINGS_SYNC_ENABLED` | off | Settings follow the person (stored in Jellyfin display preferences); off in the dev server and e2e |
| `SETTINGS_DEFAULTS_ENABLED` | off | The administrator's defaults and presets in `DATA_DIR/settings.json` |
| `QC_POPUP_ENABLED` | off | The "someone wants to sign in as you" pop-up |
| `QC_ONE_TAP`, `QC_HOME_NAME`, `QC_HOME_INTERFACES` | off | One-tap QR sign-in at home; home is the site name's address (default the host of `SIGNUP_PUBLIC_URL`) or the named network adapters (O-101, O-102) |

`/config.json` reports which features are on. **Every server key must also be listed in `SERVER_KEYS` in `tools/windows/native-lib.mjs`,** or the Windows supervisor drops it and the feature stays off on a native host: add it there whenever `server/config.ts` reads a new key.

### Commands

```bash
npm ci && npm run build
JELLYFIN_URL=https://media.example.org PORT=8090 npm start
npm run serve:build                      # dist-server/index.js; run with node beside dist/ (or set DIST_DIR)
npm run docker:build
JELLYFIN_URL=https://media.example.org npm run docker:run    # http://localhost:8080, removed when stopped
# PowerShell: $env:JELLYFIN_URL = "https://media.example.org"; $env:PORT = "8090"; npm start
```

`docker:run` passes only `JELLYFIN_URL`; for anything more use `docker run` or the compose example. A rebuild replaces the image; a running container keeps the old one until it is removed and started again (`docker rm -f <c>`, `docker run -d --name <c> --restart unless-stopped …`, then `docker ps` shows "healthy"). The image's About page shows `unknown` as commit (no `.git` in the build), so label a build by hand: `docker build -t wholphin-web --label <key>=$(git rev-parse --short HEAD) .`; `docker image inspect wholphin-web --format '{{json .Config.Labels}}'` reads it back. A check that plays video runs the image against the throwaway server on a local address with `HSTS=false`, and removes the container afterwards.

## Windows-native hosting (`tools/windows/`)

Runs the production server on Windows without Docker: hidden, restarted after a crash, started at sign-in, updated with automatic rollback, optionally with a tray icon (O-78, T-100 to T-102). Run the scripts through their npm scripts or `powershell -NoProfile -ExecutionPolicy Bypass -File tools\windows\<name>.ps1`; flags after `--` (`npm run native:status -- -Port 8090`). Run `native:build` and `native:package-release` from PowerShell: Git Bash's `tar` reads `D:` as a remote host. Needs PowerShell 5.1 and Node 24 on `PATH`.

```powershell
copy tools\windows\server.example.env dev\native\server.env   # then set at least PORT and JELLYFIN_URL
npm run native:build; npm run native:start; npm run native:status
```

`dev/native/` (git-ignored) holds `releases/<commit>/`, the `current` and `previous` pointers, `bin/` (copies of `supervise.mjs`, `native-lib.mjs`, `native-cli.mjs` and the exe), `run/<port>/`, `logs/<port>/` and `server.env`: `KEY=VALUE` lines in UTF-8 (a file written by PowerShell 5.1's `>` is UTF-16 and refused) with the server keys plus `NATIVE_LOG_MAX_MB`, `NATIVE_LOG_FILES`, `NATIVE_NODE`. The server binds to `127.0.0.1` unless `HOST` says otherwise.

| Script | What it does |
|---|---|
| `build-release.ps1 [-Ref] [-AllowDirty] [-Activate]` | `git archive` of the commit into a scratch folder, builds `dist/` and the one-file server at low priority, sets `WW_BUILD_COMMIT`/`WW_BUILD_DATE`. Only the first release, or `-Activate`, becomes current; never deletes a release |
| `start.ps1`, `stop.ps1 [-TimeoutSec]` | Start hidden under the supervisor (through the tray app or the scheduled task when present) and wait for health; stop cleanly and hold it stopped so the watchdog does not restart it |
| `status.ps1` | State, release, process ids, restarts, health, log size, task, releases; which keys are set, never their values |
| `update.ps1 [-Release] [-NoRestart]`, `rollback.ps1` | Switch to a clean build of the checked-out commit (never simply the newest), check health, return to the previous release when unhealthy; rollback twice toggles. On another `-Port` the pointers stay |
| `install-autostart.ps1 [-Trigger Logon\|Startup] [-LogonType S4U\|Interactive] [-Launcher Node\|App] [-WatchdogMinutes 5] [-StartNow]`, `uninstall-autostart.ps1 [-Stop]` | The scheduled task "Wholphin Web (native)": by default at sign-in, run whether signed in or not, no stored password, a watchdog every five minutes |
| `parity.ps1 [-Other <url>] [-OnlyDifferences]` | Read-only comparison with another copy (default `http://127.0.0.1:8090`): status, caching, headers, compression, body, HSTS |
| `package.ps1` | The tray app (`launcher/*.cs`) into `dev\native\bin\`; built from the working tree, not a release |
| `tray.ps1 -Command <c>` | One command to the running tray app: `status`, `state`, `tooltip`, `menu`, `ping`, `open`, `admin`, `logs`, `show-status`, `restart`, `stop`, `start`, `quit`, `double-click` |
| `package-release.ps1 [-Ref] [-AllowDirty] [-Icon <png>] [-NodeLicense <file>]` | The Windows download `Livyafin-<version>-windows-x64.zip` in `dev/local/windows-release/`: the release, the `node.exe` on `PATH` (signature checked) with its licence, the tray app, the settings template, `README-Windows.txt` and the licences. Refuses uncommitted changes, settings files and any file that names this checkout, the profile folder or the machine's host names; keeps one zip; downloads nothing (O-153) |

The tray app (`--home`, `--config`, `--port`, `--node`, `--auto`; `--test-open <file>` for headless tests) shows one icon per port; Stop holds across sign-ins, Quit lasts until the next sign-in. The download's first start writes `server.env` from the template with a new `SIGNUP_SECRET`, defaults `HOST=127.0.0.1` and `TRUST_PROXY=false`, and refuses a trusted proxy with a non-loopback `HOST`. The usual cycle after a commit: `native:build`, `native:update`, and `native:rollback` if needed; the live build is replaced only after the owner's yes for that build. Tests: `tools/windows/native-lib.test.ts`.

## CI and Dependabot

`.github/workflows/ci.yml` runs on every push and pull request to `main` (a newer push cancels the older run; read-only permissions): `npm ci`, `npm run typecheck`, `npm run e2e:typecheck`, `npm run test`, `npm run lint`, `npm run build`, and, when a `Dockerfile` exists, an image build that pushes nothing. It does not run the end-to-end suite or the crawler (they need a Jellyfin and browsers). `.github/dependabot.yml`: npm weekly (minor and patch grouped, at most five open), GitHub Actions and the Docker base image monthly; what to do with its pull requests is open (Q-26). `gh run list --limit 3` shows recent runs. A green CI run has not been driven in a browser.

## Privacy scan and the pre-push hook

`tools/privacy-scan.mjs` finds secrets and private details in what goes public and prints only `file:line: kind`, never the value.

| Mode | Scans |
|---|---|
| `node tools/privacy-scan.mjs <folder>` | What `git add -A` would publish from a folder of the work tree (by repo path), or every file of a plain or git-ignored folder (an unpacked release tree) |
| `node tools/privacy-scan.mjs <rev>...` | Each revision's message, author lines and whole tree |
| `node tools/privacy-scan.mjs --pushed` | The pre-push hook: every outgoing commit (not only tips), annotated tag and ref name that `origin` does not have yet |

- Kinds: private keys, known token formats, tokens, passwords, authorization headers, env values, private and public IP addresses, tailnet names, machine paths, e-mail addresses. File names count (line 0); binary files are checked for terms, local secrets and machine paths.
- **Never-allowed terms:** the owner's own, one per line in the git-ignored `dev/local/privacy-terms.txt`, and the secret values of every git-ignored env file in the work tree, read at run time. Owner terms match without regard to case, as whole words (a letter end may not join a letter, a digit end a digit; a lower-to-upper case change is an end; inside binary files they match anywhere).
- **`tools/privacy-allow.txt`** holds the narrow, public exceptions: `<kind> <value regex>` or, for `private-ip`, `machine-path`, `email` and `env-value`, `<kind> <path glob> <value regex>`. A rule must not read as what it allows (`^/Users/(u1)$`, `C:\\+x`); the scan reads the allowlist like any other file.
- Exit 0 clean, 1 on any hit, 2 when it cannot read something or has no owner terms (it fails closed).
- **The hook** is `.githooks/pre-push`; `npm run hooks` (also run by `postinstall`) sets `core.hooksPath` to `.githooks`. It scans every push except one to exactly the private repository's URL named in local git config `privacyscan.skipUrl`, and only while that URL is not `origin`'s. **Nobody skips it, the lead included: never `git push --no-verify`, never `git -c core.hooksPath=… push`** (the owner's rule).

## Releases to the public repository

The project lives in two repositories (O-33, O-35, T-58): the private one holds the full history and is where work happens; the public one holds the cleaned tree, **one new commit per release** on its branch. **The private history is never pushed to the public remote**: a plain push of `main` there would publish every old commit (rewriting history in place would not help either: the host keeps old commits reachable through pull-request refs).

1. **Privacy pass first.** A sweep of the difference since the last release by several readers, each finding checked by a second reader told to refute it, plus `node tools/privacy-scan.mjs` over the release tree. The bar: decisions may be told; nothing that describes the owner, a home, a machine or a server, no credentials, account names, e-mail addresses, real server addresses, machine paths, or pictures of a real server.
2. **Checks** (T-91): exactly what CI runs (`npm run typecheck`, `npm run e2e:typecheck`, `npm run test`, `npm run lint`, `npm run build`) plus the whole browser suite (`npm run e2e`), from a clean copy of the release commit under `shots/out/`, through the heavy lock. The browser suite does not type-check its specs: only `e2e:typecheck` finds a type error there.
3. **One commit** whose parent is the public branch's tip and whose tree is the release tree, made with a no-reply identity and UTC dates, then pushed alone; the pre-push hook scans it.

```bash
TZ=UTC git -c user.name='<no-reply name>' -c user.email='<no-reply address>' \
  commit-tree '<release tree>' -p '<tip of the public branch>' -m '<release message>'
git push '<public remote>' '<new commit>:refs/heads/<public branch>'
```

**A release tree that differs from `main`** (T-123): working material stays out and notes go out in neutral wording, written with a temporary index so `main`'s files and index are untouched:

```bash
export GIT_INDEX_FILE=<scratch>/release.index
git read-tree HEAD && git add -u              # main's tree plus working-tree edits (untracked files stay out)
git rm --cached -q <file not to publish> ...
git update-index --cacheinfo 100644,$(git hash-object -w <neutral copy>),<path>
git write-tree                                # the release tree
```

`tools/code-map/` must name only files present in that tree, or the map test fails in public CI. To prove the tree, unpack it into a fresh folder under `shots/out/` (see "Other working rules" for `git archive` in PowerShell) and run the tests there with the main checkout's Vitest (`node ../../../node_modules/vitest/vitest.mjs run`); `git diff --stat <release tree> <working-state tree>` lists every path that differs. Commit hashes in the documents are the private repository's.

## The fast path for small changes

A small, clear interface change takes the fast path (O-38, T-63); a large or risky one is a multi-agent job with the expected time stated first. Before it is shown: the edit, `npm run check`, the one browser test that covers it (`npx playwright test e2e/specs/<area>.spec.ts -g "<title>"`, through the lock), one or two headless pictures of the changed screen (recorded frames at normal speed for an animated change, T-62), the commit by the lead, and a build. The owner sees the picture and the request for a go in one message; a new build replaces the live one only after the owner's yes for that build, and every build carries its commit (O-45, T-64). After, out of the owner's way: the full suite and the other engines.

## Agent logs and conversation export

- `node tools/archive-agent-logs.mjs "<session folder>"` writes each agent's brief and final report, and each workflow run's script and results, into the git-ignored `.agent-logs/` (`agents/<id>.md`, `workflows/<run>/`, `index.md`), so the history can be written from primary sources. Running it again overwrites its files.
- `npm run conversation [-- "<session>"]` (`tools/export-conversation.mjs`) writes the whole session (newest of this project by default; a `.jsonl` file, folder or id) as git-ignored `conversation.md` and `conversation/` (`agents/`, `workflows/`, `index.md`, `images/`). `--limit <n>` characters kept per tool input and output (2000; 0 keeps all), `--no-agent-images`, `--force`; `--every <n> --quiet` for a Claude Code "Stop" hook in the personal, git-ignored `.claude/settings.local.json`.

## Agents and their notes

Role files are in `.claude/agents/`: `admin`, `android`, `designer`, `frontend`, `performance`, `playback`, `ponytail`, `security`, `status`. Each kept agent reads its notes first and updates them after each task: `src/features/common/AGENT-NOTES.md` (frontend), `src/features/playback/AGENT-NOTES.md`, `tools/admin/AGENT-NOTES.md`, `tools/android/AGENT-NOTES.md`, `tools/design/AGENT-NOTES.md`, `tools/perf/AGENT-NOTES.md`, `tools/settings/AGENT-NOTES.md`. Every agent works with the project skill `.claude/skills/ponytail/SKILL.md` (smallest complete change, a fresh-eyes check of its own diff); there is no separate Ponytail reviewer, and the lead reads every diff before committing. The rules on this page hold for all of them.

## Dependencies

- **Overrides** in `package.json`: `rvfc-polyfill` is replaced by the project's own `vendor/rvfc-polyfill` (the original is GPL-3.0, which does not fit GPL-2.0-only); `onnxruntime-node` and `sharp`, pulled in by the voice recognizer's package but never used in a browser, by `vendor/node-only-stub`. The AC-3 and E-AC-3 decoder is installed from `vendor/eac3-web-player-1.0.1.tgz`: a new version is a new tarball and a changed line in `package.json`.
- **`npm audit`**: findings that npm can fix only with `npm audit fix --force`, which would move the build tool and test runner back a major version, are not forced; check again when a fixed release appears (T-35, Q-27).
- Use `npx` only for tools installed in the repository: for anything else it downloads and runs a package.

## Other working rules

| Rule | Why |
|---|---|
| Build a patch from HEAD's text plus only your own hunks, never a whole working file | A whole file once carried another change's import, and HEAD did not type-check for three commits |
| Never pipe a commit script's output (into `grep`, for example); check its exit code before the next step | A pipe hid a failing test and one commit swallowed another |
| In PowerShell write `git archive` to a file; never pipe it to `tar` | PowerShell corrupts the binary stream |
| Several agents share this tree: stay inside your assignment, do not commit, push or change branches (the lead does) | Parallel edits collide ([CLAUDE.md](../CLAUDE.md)) |

## First day

Install Node 24 and Docker; `npm ci` (every `quiet-playwright` line says `applied` or `already applied`, and the hook is set); `npx playwright install chromium firefox webkit`. Optionally put an upstream checkout at `reference/wholphin/` (only to re-run `gen:strings` or read the Kotlin). Set up the test server ("Throwaway test servers", first time) until `npm run ts:verify` prints only PASS lines. Then `npm run dev` and `http://localhost:5173/dev/login?server=test`; `npm run check`; through the lock, `npm run test`, `npm run shots:quick`, `npm run e2e`. On a shared machine start the low-priority keeper first. Read [CLAUDE.md](../CLAUDE.md), then [STATUS.md](STATUS.md).
