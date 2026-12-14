// Helpers the player specs share: the <video> element's state, a remembered track choice, waiting for a decoded picture, starting paused, pausing on a time, the server's session, and leaving the player.
import { expect, type Page } from '@playwright/test'
import type { Item, JellyfinApi } from './api'

const norm = (id: string) => id.replace(/-/g, '').toLowerCase()

/** What the player's <video> element says right now. */
export function videoState(page: Page) {
  return page.locator('video').evaluate((v: HTMLVideoElement) => ({
    currentTime: v.currentTime,
    duration: v.duration,
    paused: v.paused,
    seeking: v.seeking,
    readyState: v.readyState,
    videoWidth: v.videoWidth,
    videoHeight: v.videoHeight,
    playbackRate: v.playbackRate,
    volume: v.volume,
    currentSrc: v.currentSrc,
  }))
}

/**
 * The track choice the player remembers for an item (stores/playbackChoices.ts), written before the app starts:
 * the same state as after picking the tracks in the player's dialogs, without depending on their layout.
 */
export async function rememberTracks(page: Page, api: JellyfinApi, itemId: string, tracks: { audio?: number; subtitle?: number }) {
  const server = await api.get<{ Id: string }>('/System/Info/Public')
  const key = `wholphin.playbackChoices.v1.${norm(server.Id)}:${norm(api.userId)}`
  const row = { itemId: norm(itemId), sourceId: norm(itemId), audioIndex: tracks.audio ?? -1, subtitleIndex: tracks.subtitle ?? -1, updated: Date.now() }
  await page.addInitScript(
    ({ key, row }) => {
      try {
        const doc = (JSON.parse(localStorage.getItem(key) ?? 'null') as { items?: Record<string, unknown> } | null) ?? { items: {}, stc: {} }
        doc.items = { ...doc.items, [row.itemId]: row }
        localStorage.setItem(key, JSON.stringify(doc))
      } catch {
        // about:blank has no storage
      }
    },
    { key, row },
  )
}

/**
 * Waits until the picture is decoded and the position is past `seconds`; `settled` also waits for a seek to land,
 * `running` for the video to be playing.
 */
export async function waitForPicture(page: Page, seconds: number, opts: { settled?: boolean; running?: boolean } = {}) {
  await page.waitForFunction(
    ({ seconds, settled, running }) => {
      const v = document.querySelector('video')
      return !!v && v.readyState >= 2 && !(settled && v.seeking) && !(running && v.paused) && v.currentTime > seconds
    },
    { seconds, settled: !!opts.settled, running: !!opts.running },
    { timeout: 30_000 },
  )
}

/** Opens the player at `startMs` and pauses it once the picture there is decoded. */
export async function playPaused(page: Page, item: Item, startMs = 0) {
  await page.goto(`/play/${item.Id}?t=${startMs}`)
  await waitForPicture(page, startMs / 1000 + 0.3, { settled: true })
  // k = play / pause. Pressed again when the video still runs: the first key of a page can arrive before the
  // player listens.
  const paused = () => videoState(page).then((v) => v.paused)
  await expect(async () => {
    if (!(await paused())) await page.keyboard.press('k')
    await expect.poll(paused, { timeout: 2_000 }).toBe(true)
  }).toPass({ timeout: 15_000 })
}

/** Pauses on an exact time, as dragging the seek bar would, and waits until the picture there is decoded. */
export async function pauseAt(page: Page, seconds: number) {
  await page.locator('video').evaluate((v: HTMLVideoElement, t) => {
    v.pause()
    v.currentTime = t
  }, seconds)
  await expect.poll(() => videoState(page).then((v) => !v.seeking && v.readyState >= 2)).toBe(true)
}

export interface ServerSession {
  NowPlayingItem?: { Id?: string }
  PlayState?: { PlayMethod?: string }
  TranscodingInfo?: { IsVideoDirect?: boolean; IsAudioDirect?: boolean; TranscodeReasons?: string[] } | null
}

/** The server's own view of the session playing `itemId` (the test user sees its own sessions). */
export async function serverSession(api: JellyfinApi, itemId: string): Promise<ServerSession | undefined> {
  return (await api.get<ServerSession[]>('/Sessions', { activeWithinSeconds: 60 })).find((s) => norm(s.NowPlayingItem?.Id ?? '') === norm(itemId))
}

/** Backs out of the player and waits until the server has answered the Stopped report (its session is closed). */
export async function leavePlayer(page: Page) {
  const stopped = page.waitForRequest((r) => /\/Sessions\/Playing\/Stopped/.test(r.url()), { timeout: 20_000 })
  for (let i = 0; i < 8 && new URL(page.url()).pathname.startsWith('/play'); i++) await page.keyboard.press('Escape')
  await expect(page).not.toHaveURL(/\/play\//)
  await (await stopped).response()
}
