// The screens of the Help guides' steps: for each guide, how to reach each step's screen on the phone page and which control is its tap spot (used by tools/help/shots.mjs).
//
// A scene's run({ page, app, lang }) returns, in order, { shot, target?, after? }: `shot` is the key in
// src/features/help/shots.gen.json and guides.json, `target` a Playwright locator (or { boundingBox }) around the control
// to tap (none: the step shows the screen only), `after` runs once the picture is taken (e.g. the tap that leads to the
// next screen). `session: 'signedOut'` starts with the test server known and nobody signed in. Taps are real touch
// taps, so the app behaves as on a phone. `lang` is the page's language (the pictures' language). `signup: true` runs
// against our real sign-up routes on the dev server (tools/dev-stack), sign-ups and resets open.
import { readFileSync } from 'node:fs'
import { drawnPicture } from './drawn-screens.mjs'
import { SEARCH_TEXT } from './seerr-stage.mjs'

/** The test server's film the guides show (a free Blender film). */
const FILM = 'Big Buck Bunny'
/** The test server's film with subtitle tracks (English, French, Spanish; no Hebrew). */
const SUBS_FILM = 'Multi Track Showcase'

const strings = (lang) => JSON.parse(readFileSync(new URL(`../../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'))
const extra = (lang) => JSON.parse(readFileSync(new URL(`../../src/i18n/extra/${lang}.json`, import.meta.url), 'utf8'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function tap(page, locator) {
  const b = await locator.boundingBox()
  if (!b) throw new Error('nothing to tap')
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
}

/** A step that shows `target`, then taps it, waits for `next` (on the next screen) and lets the screen settle. */
function tapStep(page, shot, target, next, { timeout = 20_000, state = 'visible', settle = 500 } = {}) {
  return {
    shot,
    target,
    after: async () => {
      await tap(page, target)
      await next.waitFor({ state, timeout })
      await sleep(settle)
    },
  }
}

/** A step that shows both password fields, then fills them. */
function passwordsStep(shot, pw, pw2) {
  return {
    shot,
    target: both(pw, pw2),
    after: async () => {
      await pw.fill('help-guide-pw')
      await pw2.fill('help-guide-pw')
    },
  }
}

/** Waits (45 s at most, then goes on) until the Home row pictures in view have loaded. */
function homePictures(page) {
  return page
    .waitForFunction(() => [...document.querySelectorAll('[data-home-row] img')].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete), null, { timeout: 45_000 })
    .catch(() => {})
}

/** Waits until the video plays past its first second. */
function videoPlaying(page) {
  return page.waitForFunction(
    () => {
      const v = document.querySelector('video')
      return !!v && v.readyState >= 2 && v.currentTime > 1
    },
    null,
    { timeout: 30_000 },
  )
}

/** Home with the menu button showing and the first pictures loaded; returns the menu button. */
async function homeMenu(page, app) {
  await page.goto(`${app}/`)
  const menu = page.locator('button[data-shell-menu]')
  await menu.waitFor({ state: 'visible', timeout: 30_000 })
  await homePictures(page)
  return menu
}

/**
 * Real people must not appear in the guides: a film page's credits (the People row, "Directed by …") are hidden in the
 * picture only, found by the app's own labels in the page's language.
 */
async function hideRealPeople(page, lang) {
  const s = strings(lang)
  const people = s.people_title ?? 'People'
  const directed = String(s.directed_by ?? 'Directed by {{p1}}').split('{{p1}}')[0].trim()
  await page.evaluate(
    ([people, directed]) => {
      for (const el of document.querySelectorAll('section[aria-label]')) if (el.getAttribute('aria-label') === people) el.style.display = 'none'
      for (const el of document.querySelectorAll('p')) if (directed && el.textContent?.trim().startsWith(directed)) el.style.visibility = 'hidden'
    },
    [people, directed],
  )
}

/** The video's visible picture (the element fills the screen; the picture is letterboxed inside it), as a locator-like box. */
function pictureOf(page) {
  return {
    boundingBox: () =>
      page.evaluate(() => {
        const v = document.querySelector('video')
        if (!v || !v.videoWidth) return null
        const r = v.getBoundingClientRect()
        const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight)
        const w = v.videoWidth * scale
        const h = v.videoHeight * scale
        return { x: r.x + (r.width - w) / 2, y: r.y + (r.height - h) / 2, width: w, height: h }
      }),
  }
}

/** The clickable element around a visible text inside the open player sheet. */
function inSheet(page, text) {
  return page
    .locator('[data-player-sheet] [role="dialog"], [role="dialog"]')
    .last()
    .getByText(text, { exact: false })
    .first()
    .locator('xpath=ancestor-or-self::*[self::button or @role="menuitem" or @role="menuitemradio" or @role="option" or @role="radio"][1]')
}

/** One box around two controls (e.g. both password fields), as a locator-like box. */
function both(a, b) {
  return {
    boundingBox: async () => {
      const [p, q] = [await a.boundingBox(), await b.boundingBox()]
      if (!p || !q) return null
      const x = Math.min(p.x, q.x)
      const y = Math.min(p.y, q.y)
      return { x, y, width: Math.max(p.x + p.width, q.x + q.width) - x, height: Math.max(p.y + p.height, q.y + q.height) - y }
    },
  }
}

/** The sign-in page's people list (the test server known, nobody signed in): Who's watching? */
async function peopleList(page, app) {
  await page.goto(`${app}/setup/servers`)
  const server = page.locator('[data-setup] [role=button], [data-setup] button').first()
  await server.waitFor({ state: 'visible', timeout: 30_000 })
  if (!page.url().includes('/setup/users')) await tap(page, server)
  await page.locator('[data-page-language]').waitFor({ state: 'visible', timeout: 30_000 })
}

/** One of the dev server's stack controls (POST /__dev/stack, tools/dev-stack/vite.ts) on the app at `app`. */
export async function devStack(app, op, body = {}) {
  const res = await fetch(`${app}/__dev/stack`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, ...body }) })
  if (!res.ok) throw new Error(`dev stack ${op}: HTTP ${res.status} ${await res.text()}`)
  return res.json()
}

/**
 * Lets the waiting page see the answer at once, should its live channel be slow: the page checks again when it comes
 * back into view, and by itself once a minute.
 */
async function recheck(page, until) {
  await page.evaluate(() => {
    const set = (v) => Object.defineProperty(document, 'visibilityState', { value: v, configurable: true })
    set('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    set('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
  })
  await until.waitFor({ state: 'visible', timeout: 75_000 })
}

/** A step that shows the waiting page, then has the server approve `name`'s request and waits for the password fields. */
function approvedStep(page, shot, waiting, name, kind, pw) {
  return {
    shot,
    target: waiting,
    after: async () => {
      // approved on the server as an administrator would (no account is made: the guide stops before Save)
      await devStack(new URL(page.url()).origin, 'approve', { username: name, kind })
      await recheck(page, pw)
      await sleep(500)
    },
  }
}

/** An invented person for the sign-up and reset forms (no real names). */
const PERSON = {
  he: { name: 'Dana', who: 'דנה, האחות של אבי', reach: 'דנה, האחות של אבי. אפשר בוואטסאפ' },
  en: { name: 'Dana', who: "Dana, Avi's sister", reach: "Dana, Avi's sister. WhatsApp is fine" },
}

/** Guide 6 is read by someone whose app is in the other language: its pictures point at the language they want. */
const wanted = (lang) => (lang === 'he' ? { tag: 'en', name: 'English' } : { tag: 'he', name: 'עברית' })

export const SCENES = [
  // 4 · Ask for a film or a show (Request content without a Seerr sign-in; tools/help/seerr-stage.mjs, invented films):
  // a person who may request: the menu, Request content, the search, Request, then the request's row
  {
    guide: 'request',
    seerr: { permissions: 32 },
    async run({ page, app }) {
      const menu = await homeMenu(page, app)
      const entry = page.locator('[data-drawer-id="a_requests"]')
      const search = page.locator('[data-request-search] input').first()
      const request = page.locator('[data-request-action="request"]').first()
      const sentRow = page.locator('[data-request-row]').filter({ has: page.locator('[data-request-action="sent"]') }).first()
      return [
        tapStep(page, 'g4-1', menu, entry, { timeout: 15_000, settle: 600 }),
        {
          shot: 'g4-2',
          target: entry,
          after: async () => {
            await tap(page, entry)
            await search.waitFor({ state: 'visible', timeout: 20_000 })
            await search.fill(SEARCH_TEXT)
            await request.waitFor({ state: 'visible', timeout: 20_000 })
            await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
            await sleep(600)
          },
        },
        { shot: 'g4-3', target: page.locator('[data-request-search]').first() },
        tapStep(page, 'g4-4', request, sentRow, { settle: 600 }),
        { shot: 'g4-5', target: sentRow },
      ]
    },
  },
  // 4 · only for people without request access: every Request reads "Ask for access"
  {
    guide: 'request',
    seerr: { permissions: 0 },
    async run({ page, app }) {
      await page.goto(`${app}/requests?q=${encodeURIComponent(SEARCH_TEXT)}`)
      const ask = page.locator('[data-request-action="askAccess"]').first()
      await ask.waitFor({ state: 'visible', timeout: 30_000 })
      await sleep(600)
      return [{ shot: 'g4-x', target: ask }]
    },
  },
  // 1 · Create an account (our sign-up routes): the button, the form's two fields, Send, waiting, approved, Save
  {
    guide: 'create-account',
    session: 'signedOut',
    signup: true,
    async run({ page, app, lang }) {
      const x = extra(lang)
      const who = PERSON[lang]
      await peopleList(page, app)
      const create = page.getByRole('button', { name: x.web_login_create }).or(page.getByRole('link', { name: x.web_login_create })).first()
      const name = page.getByLabel(x.web_signup_username).first()
      const note = page.getByLabel(x.web_signup_who).first()
      const send = page.getByRole('button', { name: x.web_signup_send })
      const waiting = page.locator('[data-signup-view="waiting"]')
      const pw = page.getByLabel(x.web_signup_password, { exact: true }).first()
      const pw2 = page.getByLabel(x.web_signup_password2).first()
      return [
        tapStep(page, 'g1-1', create, name),
        { shot: 'g1-2', target: name, after: async () => name.fill(who.name) },
        { shot: 'g1-3', target: note, after: async () => note.fill(who.who) },
        tapStep(page, 'g1-4', send, waiting),
        approvedStep(page, 'g1-5', waiting, who.name, 'signup', pw),
        passwordsStep('g1-6', pw, pw2),
        { shot: 'g1-7', target: page.getByRole('button', { name: x.web_signup_finish }) },
      ]
    },
  },
  // 2 · I forgot my password (our sign-up routes): your circle, "Forgot password?", ask, the form, Send, waiting, approved, Save
  {
    guide: 'forgot-password',
    session: 'remembered',
    signup: true,
    async run({ page, app, lang }) {
      const x = extra(lang)
      await peopleList(page, app)
      const me = page.getByRole('button', { name: /^tester/i }).first()
      const forgot = page.getByRole('button', { name: x.web_reset_forgot }).or(page.getByRole('link', { name: x.web_reset_forgot })).first()
      const ask = page.getByRole('button', { name: x.web_reset_ask }).or(page.getByRole('link', { name: x.web_reset_ask })).first()
      const note = page.getByLabel(x.web_reset_who).first()
      const send = page.getByRole('button', { name: x.web_reset_send, exact: true })
      const waiting = page.locator('[data-signup-view="waiting"]')
      const pw = page.getByLabel(x.web_reset_password, { exact: true }).first()
      const pw2 = page.getByLabel(x.web_reset_password2).first()
      return [
        tapStep(page, 'g2-1', me, forgot),
        tapStep(page, 'g2-2', forgot, ask),
        tapStep(page, 'g2-3', ask, note),
        { shot: 'g2-4', target: note, after: async () => note.fill(PERSON[lang].reach) },
        tapStep(page, 'g2-5', send, waiting),
        approvedStep(page, 'g2-6', waiting, 'tester', 'reset', pw),
        passwordsStep('g2-7', pw, pw2),
        { shot: 'g2-8', target: page.getByRole('button', { name: x.web_reset_save }) },
      ]
    },
  },
  // 5 · Watching: a film on Home, Play, the playing picture
  {
    guide: 'watch',
    async run({ page, app, lang }) {
      await page.goto(`${app}/`)
      const card = page.locator('[data-home-row]').getByRole('link', { name: FILM, exact: true }).first()
      await card.waitFor({ state: 'visible', timeout: 30_000 })
      await card.scrollIntoViewIfNeeded()
      await homePictures(page)
      await sleep(800)
      const play = page.locator('[data-play-buttons] > :first-child')
      return [
        {
          shot: 'g5-1',
          target: card,
          after: async () => {
            await tap(page, card)
            await play.waitFor({ state: 'visible', timeout: 30_000 })
            await page.waitForLoadState('networkidle').catch(() => {})
            await sleep(800)
            await hideRealPeople(page, lang)
          },
        },
        {
          shot: 'g5-2',
          target: play,
          after: async () => {
            await tap(page, play)
            await videoPlaying(page)
            // the controls hide by themselves after a few seconds: the step shows the bare picture
            await page.locator('[data-player-strip]').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {})
            await page.evaluate(() => document.querySelector('video')?.pause())
            await sleep(400)
          },
        },
        { shot: 'g5-3', target: pictureOf(page) },
      ]
    },
  },
  // 5 · subtitles on a phone: "⋮", "Subtitles", the language, "None" (a film that has subtitles). Hebrew subtitles are
  // drawn: the test server has none, and its tracks may not be changed (other tests count them)
  {
    guide: 'watch',
    async run({ page, app, lang }) {
      const s = strings(lang)
      await page.goto(`${app}/search?q=${encodeURIComponent(SUBS_FILM)}`)
      const link = page.getByRole('link', { name: SUBS_FILM }).first()
      await link.waitFor({ state: 'visible', timeout: 30_000 })
      await tap(page, link)
      const play = page.locator('[data-play-buttons] > :first-child')
      await play.waitFor({ state: 'visible', timeout: 30_000 })
      await tap(page, play)
      await videoPlaying(page)
      // one tap on the picture shows the controls; pause so the picture stays the same
      await page.touchscreen.tap(195, 380)
      await sleep(450)
      await page.evaluate(() => document.querySelector('video')?.pause())
      await page.locator('[data-player-strip]').waitFor({ state: 'visible', timeout: 10_000 })
      const more = page.locator('[data-player-strip]').getByRole('button', { name: s.more, exact: true })
      const subtitles = inSheet(page, s.subtitles)
      const none = inSheet(page, s.none)
      return [
        tapStep(page, 'g5-4', more, subtitles, { timeout: 10_000 }),
        tapStep(page, 'g5-4b', subtitles, none, { timeout: 10_000 }),
        ...(lang === 'en' ? [{ shot: 'g5-5', target: inSheet(page, 'English') }] : []),
        { shot: 'g5-6', target: none },
      ]
    },
  },
  // 5 · next time: the film waits in the first row of Home ("Continue watching")
  {
    guide: 'watch',
    async run({ page, app }) {
      await page.goto(`${app}/`)
      const card = page.locator('[data-home-row]').first().getByRole('link').first()
      await card.waitFor({ state: 'visible', timeout: 30_000 })
      await homePictures(page)
      return [{ shot: 'g5-7', target: card }]
    },
  },
  // 5 · choosing Hebrew subtitles, drawn (Hebrew only; the English guide's step is a real screen)
  { guide: 'watch', drawn: (lang) => (lang === 'he' ? [{ shot: 'g5-5', html: drawnPicture(5, 5, true) }] : []) },
  // 3 · Sign in on the TV with your phone: the TV and the phone camera, drawn
  {
    guide: 'tv-sign-in',
    drawn: (lang) => [0, 1, 2, 3, 4, 5].map((i) => ({ shot: `g3-${i + 1}`, html: drawnPicture(3, i, lang === 'he') })),
  },
  // 6 · Change the language, before signing in: the language switch at the top of the sign-in page
  {
    guide: 'language',
    session: 'signedOut',
    async run({ page, app, lang }) {
      await peopleList(page, app)
      const sw = page.locator(`[data-page-language] button[lang="${wanted(lang).tag}"]`)
      await sw.waitFor({ state: 'visible', timeout: 30_000 })
      return [{ shot: 'g6-x', target: sw }]
    },
  },
  // 6 · Change the language: menu, Settings, the language row, the wanted language
  {
    guide: 'language',
    async run({ page, app, lang }) {
      const s = strings(lang)
      const menu = await homeMenu(page, app)
      const settings = page.locator('a[href="/settings"]').first()
      const row = page.getByRole('button', { name: new RegExp(`^${s.user_interface_language}`) }).first()
      // a choice: a radio in the web kit's list (a mouse), a plain row in the TV's (a finger)
      const option = page.locator('[role="menuitemradio"], [role="menuitem"]').filter({ hasText: wanted(lang).name }).first()
      return [
        tapStep(page, 'g6-1', menu, settings, { timeout: 10_000, settle: 600 }),
        tapStep(page, 'g6-2', settings, row, { timeout: 15_000, settle: 600 }),
        tapStep(page, 'g6-3', row, option, { timeout: 10_000, state: 'attached', settle: 600 }),
        { shot: 'g6-4', target: option },
      ]
    },
  },
]
