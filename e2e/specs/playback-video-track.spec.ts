// A title with two video tracks (Jellyfin 12 lists both): the player's Settings offers the choice, the second picture comes through a remux that names it, and the server copies it instead of re-encoding it.
import type { Page } from '@playwright/test'
import { TAG, expect, test } from '../fixtures'
import { leavePlayer, serverSession, videoState, waitForPicture } from '../fixtures/player'

// Chromium builds without proprietary codecs cannot decode H.264; headless Edge can (still headless and muted).
test.use({ channel: 'msedge' })

/**
 * The colour at the middle of the picture now on screen, from a screenshot: the stream is cross-origin, so the video
 * itself cannot be read back; the screenshot is decoded in the page as a data URL.
 */
async function middle(page: Page): Promise<number[]> {
  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }))
  const png = (await page.screenshot({ clip: { x: Math.round(w * 0.5) - 2, y: Math.round(h * 0.3) - 2, width: 4, height: 4 } })).toString('base64')
  return page.evaluate(async (data) => {
    const img = new Image()
    img.src = `data:image/png;base64,${data}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const g = c.getContext('2d')!
    g.drawImage(img, 0, 0)
    return Array.from(g.getImageData(1, 1, 1, 1).data.slice(0, 3))
  }, png)
}
const isMagenta = ([r, g, b]: number[]) => r > 190 && g < 70 && b > 190

test('a title with two video tracks: Settings > Video track plays the second picture, copied by the server', { tag: [TAG.writes] }, async ({ page, app, api }) => {
  test.setTimeout(120_000)
  const item = await api.findMovie('Two Video Tracks')
  await api.snapshot(item.Id)
  await app.goto('/')
  await app.setPreference('controllerTimeout', 60_000)
  await page.setViewportSize({ width: 1440, height: 810 })

  await page.goto(`/play/${item.Id}`)
  await waitForPicture(page, 1)
  expect(isMagenta(await middle(page)), 'the first picture plays first').toBe(false)
  // the clip is 10 s: at a quarter of the speed (the player's own "<" key, three steps) it does not run out on a
  // busy machine before the server has been asked (a full run once found the player closed at its end)
  for (let i = 0; i < 3; i++) await page.keyboard.press('<')
  await expect.poll(() => videoState(page).then((v) => v.playbackRate)).toBe(0.25)

  const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }))
  await page.mouse.move(w * 0.5, h * 0.4)
  await page.mouse.move(w * 0.5 + 12, h * 0.4 + 12)
  await page.locator('[data-player-button="settings"]').click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  const row = settings.getByText('Video track', { exact: true })
  await expect(row).toBeVisible()
  await expect(settings.getByText('Main picture', { exact: true })).toBeVisible()
  await row.click()

  const sheet = page.getByRole('dialog', { name: 'Video track' })
  const tracks = sheet.locator('[data-video-track]')
  await expect(tracks).toHaveCount(2)
  await expect(tracks.nth(0)).toHaveAttribute('data-current', 'true')
  await expect(tracks.nth(1)).toContainText('Second picture (magenta)')

  const remux = page.waitForRequest((r) => /master\.m3u8\?.*VideoStreamIndex=1(&|$)/i.test(r.url()), { timeout: 30_000 })
  await tracks.nth(1).getByText('Second picture (magenta)', { exact: true }).click()
  await remux
  await expect(sheet).toBeHidden()
  await expect.poll(async () => isMagenta(await middle(page)), { timeout: 30_000, message: 'the second picture is on screen' }).toBe(true)
  // paused, the session stays open on the server while it is asked
  await page.locator('video').evaluate((v: HTMLVideoElement) => v.pause())

  // the server copies the chosen picture: no re-encode (the owner's rule)
  await expect
    .poll(
      async () => (await serverSession(api, item.Id))?.TranscodingInfo?.IsVideoDirect ?? null,
      { timeout: 20_000, message: 'the server reports the picture copied' },
    )
    .toBe(true)

  await leavePlayer(page)
})
