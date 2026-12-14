// The player's Quality menu (owner decision d13): a 1080p film offers 1080p down to 360p and Auto; picking 720p asks the server for at most 720 lines at 5 Mbps, and the next playback starts on Auto again.
import { TAG, expect, test } from '../fixtures'
import { leavePlayer, playPaused, videoState, waitForPicture } from '../fixtures/player'

// Chromium builds without proprietary codecs cannot decode H.264; headless Edge can (still headless and muted).
test.use({ channel: 'msedge' })

interface InfoBody {
  MaxStreamingBitrate?: number
  DeviceProfile?: { TranscodingProfiles?: Array<{ Type?: string; Protocol?: string; Conditions?: Array<{ Property?: string; Condition?: string; Value?: string }> }> }
}

test('Settings > Quality on a 1080p film: the list, and 720p asks the server for 720 lines at 5 Mbps', { tag: [TAG.writes] }, async ({ page, app, api }) => {
  test.setTimeout(120_000)
  const film = await api.findMovie('Wing It!')
  await api.snapshot(film.Id)
  await app.goto('/')
  await app.setPreference('controllerTimeout', 60_000)
  await page.setViewportSize({ width: 1440, height: 810 })
  await playPaused(page, film, 2_000)

  const show = async () => {
    await page.mouse.move(720, 300)
    await page.mouse.move(732, 312)
  }
  await show()
  await page.locator('[data-player-button="settings"]').click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await expect(settings.getByText('Quality', { exact: true })).toBeVisible()
  await expect(settings.getByText('Auto (1080p)', { exact: true })).toBeVisible()
  await expect(settings.getByText('Max bitrate')).toHaveCount(0)
  await settings.getByText('Quality', { exact: true }).click()

  const sheet = page.getByRole('dialog', { name: 'Quality' })
  const rows = sheet.locator('[data-quality]')
  await expect(rows).toHaveText(['1080pHD', '720p', '480p', '360p', 'Auto'])
  await expect(rows.last()).toHaveAttribute('data-current', 'true')

  const asked = page.waitForRequest((r) => r.method() === 'POST' && new RegExp(`/Items/${film.Id}/PlaybackInfo`, 'i').test(r.url()), { timeout: 30_000 })
  await rows.nth(1).click()
  const body = JSON.parse((await asked).postData() ?? '{}') as InfoBody
  expect(body.MaxStreamingBitrate).toBe(5_000_000)
  const hls = body.DeviceProfile?.TranscodingProfiles?.find((p) => p.Type === 'Video' && p.Protocol === 'hls')
  expect(hls?.Conditions).toContainEqual(expect.objectContaining({ Property: 'Height', Condition: 'LessThanEqual', Value: '720' }))

  // the picture the server sends is at most 720 lines
  await waitForPicture(page, 2.5, { settled: true })
  await expect.poll(() => videoState(page).then((v) => v.videoHeight), { timeout: 30_000 }).toBeLessThanOrEqual(720)
  expect(await videoState(page).then((v) => v.videoHeight)).toBeGreaterThan(0)

  await show()
  await page.locator('[data-player-button="settings"]').click()
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByText('720p', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  // leaving reports Stopped: the server ends the conversion
  await leavePlayer(page)

  // the default is Auto (owner): playing the film again asks for the original stream, with no size cap
  const again = page.waitForRequest((r) => r.method() === 'POST' && new RegExp(`/Items/${film.Id}/PlaybackInfo`, 'i').test(r.url()), { timeout: 30_000 })
  await playPaused(page, film, 2_000)
  const fresh = JSON.parse((await again).postData() ?? '{}') as InfoBody
  expect(fresh.MaxStreamingBitrate).toBe(100 * 1024 * 1024)
  const freshHls = fresh.DeviceProfile?.TranscodingProfiles?.find((p) => p.Type === 'Video' && p.Protocol === 'hls')
  expect(freshHls?.Conditions ?? []).not.toContainEqual(expect.objectContaining({ Property: 'Height' }))
  await show()
  await page.locator('[data-player-button="settings"]').click()
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByText('Auto (1080p)', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await leavePlayer(page)
})
