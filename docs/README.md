# Wholphin Web documentation

The index of the project's documents: what the project is, the living set, the archive, where status lives and how to find code.

## What this project is

Wholphin Web is an unofficial web port of [Wholphin](https://github.com/damontecres/Wholphin), the Android TV client for the Jellyfin media server, ported from upstream commit `8dcf189`. People see it as **Livyafin**. The goal is the TV app's look, structure and features in a browser: desktop first, also tablets and phones, driven by mouse, keyboard or touch, with a layout that fills the window instead of a fixed TV screen. It includes the TV app's Seerr integration (Seerr is the request manager for titles not in the library yet) and plays video in the browser, letting Jellyfin remux or transcode only what the browser cannot play. Beyond the TV app's scope it has web-only parts: an admin panel for the server's administrators, a release calendar, Request content, sign-up with approval, and hosting on Windows without Docker.

Technically it is a React and TypeScript single-page app plus a small Node server that serves the app, publishes its runtime settings and carries the optional server features; it ships as a Docker image or runs natively on Windows. It was written by AI coding agents under the direction of the repository owner. Licence: GPL-2.0-only, as upstream, with an added permission for three Apache-2.0 components ([LICENSE-EXCEPTION.md](../LICENSE-EXCEPTION.md)). It is not affiliated with the Wholphin author or with Jellyfin.

## The living set

Reference: what is true now, with no dates or history. In reading order:

| Document | What it holds |
|---|---|
| [STATUS.md](STATUS.md) | What works right now, how it is checked, known problems and limits. |
| [DEVIATIONS.md](DEVIATIONS.md) | Every difference from the TV app, by area: adapted, not ported, upstream bugs fixed, web-only additions. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the code is organized, by topic. |
| [TOOLING.md](TOOLING.md) | Every command, script, environment key, guard and working rule. |
| [deploy.md](deploy.md) | Running the app in production behind a reverse proxy. |
| [spec/](spec/) | The TV app's behaviour, written down from its Kotlin source, which the port follows; also the research and plans of the web-only features (`spec/admin/`, `spec/auth/`, `spec/settings/`, `spec/design/`, `spec/tv/`). |
| [CLAUDE.md](../CLAUDE.md) | The working agreement and the hard safety rules every agent follows. |

In the repository root: [README.md](../README.md) (the public front page), [CONTRIBUTING.md](../CONTRIBUTING.md), [SECURITY.md](../SECURITY.md), [LICENSE](../LICENSE), [LICENSE-EXCEPTION.md](../LICENSE-EXCEPTION.md) and [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md). [screenshots/](screenshots/) holds the pictures the root README shows.

## The archive: `history/`

Append-only: files are added or appended to, never rewritten. Text removed from a living document is copied here first, so nothing is lost.

| File | What it holds |
|---|---|
| [history/PROJECT-LOG.md](history/PROJECT-LOG.md) | What was done, in order: each phase, who did it, what was and was not verified, problems and commits. |
| [history/DECISIONS.md](history/DECISIONS.md) | Who decided what and why: the owner's decisions (O-n), the lead's technical ones (T-n), choices agents made (A-n) and questions (Q-n). The other documents cite these numbers. |
| [history/final-merge-notes.md](history/final-merge-notes.md) | The record of the final merge of the parallel build lines and the rounds after it: conflicts, checks, findings and repairs. |
| [history/wave3a-merge-notes.md](history/wave3a-merge-notes.md) | The hand-over notes of the playback, settings, Seerr and server branch for whoever merged it. |
| [history/parity-notes.md](history/parity-notes.md) | The pass that compared every screen with pictures of the TV app: method, fixes per area, and what still differs. |
| [history/STATUS-2026-12-14.md](history/STATUS-2026-12-14.md) | STATUS.md before it was cut to facts: the landing block, every recorded run and its numbers, the open items and what the owner had to decide. |
| [history/README-2026-12-14.md](history/README-2026-12-14.md) | This index before the rewrite: the project's narrative state, the status labels and the terms (branches, rounds, releases) the older records use. |
| [history/ARCHITECTURE-2026-12-14.md](history/ARCHITECTURE-2026-12-14.md), [history/TOOLING-2026-12-14.md](history/TOOLING-2026-12-14.md), [history/DEVIATIONS-2026-12-14.md](history/DEVIATIONS-2026-12-14.md) | Full copies of those documents before they were rewritten as reference: every dated passage, branch label, check record and section that was cut. Older records cite their numbered sections. |

## Where status lives

Two places, each with one job. [STATUS.md](STATUS.md) says what works now, how it is checked, and the known problems and limits; the other documents link to it instead of repeating it. Live progress (what is being worked on, what waits for the owner, what comes next) lives only on the owner's private status page, outside the repository.

## Finding code

Run `npm run map` (about two seconds). It writes `docs/CODE-MAP.md`, which is git-ignored, so write a fresh copy whenever you need it. It lists what a person sees or does with the files responsible, every screen with its page file, every `data-*` marker with the files that set it, and one line for every source file. Its hand-kept parts are `tools/code-map/where.json` and `tools/code-map/folders.json`; `npm run test` fails when they name a file that is gone. [ARCHITECTURE.md](ARCHITECTURE.md) explains how the parts fit together.

## Keeping the docs current

| When | Do |
|---|---|
| What works changes (a feature lands, a check is added, a problem is found or fixed) | Update [STATUS.md](STATUS.md). |
| Work starts, waits for the owner or changes state | Update the owner's status page, not the repository. |
| Something is decided | Append an entry to [history/DECISIONS.md](history/DECISIONS.md) with the next free number. |
| A round of work ends | Append a phase to [history/PROJECT-LOG.md](history/PROJECT-LOG.md). |
| TV behaviour is adapted, dropped or fixed, or a web-only feature is added | Add a row to the right area of [DEVIATIONS.md](DEVIATIONS.md). |
| Structure or commands change | Change [ARCHITECTURE.md](ARCHITECTURE.md) or [TOOLING.md](TOOLING.md) to say what is true now; change the root README when what a user sees or how the app is run changes. |
| Text is to be removed from a living document | Copy it into `history/` first. |
| A production dependency changes | Run `npm run gen:licenses` and update [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md) from the regenerated list; a new Apache-2.0 component needs the owner's attention for [LICENSE-EXCEPTION.md](../LICENSE-EXCEPTION.md). |
| Before a public release | A privacy pass over the whole tree, these documents included (the procedure is in [TOOLING.md](TOOLING.md)). |

Builders do not edit these files; their reports list deviations, fixed upstream bugs, decisions and what was verified, and the lead folds them in ([CLAUDE.md](../CLAUDE.md), "Documentation").

The documents are public: no credentials, account names, email addresses, real server addresses, machine-specific absolute paths or titles of anyone's media.

## Raw material outside the repository

Git-ignored, so only on the development machine: `.agent-logs/` (every agent's brief and report, rebuilt with `node tools/archive-agent-logs.mjs`), `shots/out/` (crawler runs), `refshots/out/` (reference pictures of the TV app), `reference/` (the upstream source, read-only), `dev/testserver/data/` (the throwaway test server's data) and `.env.local` (local addresses and test credentials).
