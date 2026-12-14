// The player's Quality list: which sizes a film offers, their labels, and what each choice asks the server for.
import type { MediaStream } from '@jellyfin/sdk/lib/generated-client/models'
import { describe, expect, it } from 'vitest'
import { qualityLabel, qualityRequest, qualitySteps, sizeClass } from './quality'

const film = (Width: number, Height: number): MediaStream => ({ Type: 'Video', Width, Height })
const heights = (v: MediaStream) => qualitySteps(v).map((s) => s.height)

describe('quality list', () => {
  it('offers the sizes up to the film\'s own, highest first, with YouTube\'s marks', () => {
    expect(heights(film(3840, 2160))).toEqual([2160, 1440, 1080, 720, 480, 360])
    expect(heights(film(1920, 1080))).toEqual([1080, 720, 480, 360])
    expect(heights(film(1280, 720))).toEqual([720, 480, 360])
    // a wide film is classed by its width as well
    expect(heights(film(1920, 800))).toEqual([1080, 720, 480, 360])
    expect(heights(film(0, 0))).toEqual([])
    expect(qualitySteps(film(3840, 2160)).map((s) => s.badge)).toEqual(['4K', 'HD', 'HD', null, null, null])
    expect(sizeClass(1920, 1080)).toBe(1080)
  })

  it('labels a size as YouTube does', () => {
    expect(qualityLabel(720)).toBe('720p')
    expect(qualityLabel(2160, 23.976)).toBe('2160p')
    expect(qualityLabel(1080, 59.94)).toBe('1080p60')
    expect(qualityLabel(1080, 50)).toBe('1080p50')
  })

  it('Auto and the film\'s own size play it untouched; a smaller size caps height and bitrate', () => {
    const v = film(1920, 1080)
    const settings = 100 * 1024 * 1024
    expect(qualityRequest(null, v, settings)).toEqual({ maxHeight: null, maxBitrate: settings })
    expect(qualityRequest(1080, v, settings)).toEqual({ maxHeight: null, maxBitrate: settings })
    expect(qualityRequest(720, v, settings)).toEqual({ maxHeight: 720, maxBitrate: 5_000_000 })
    expect(qualityRequest(360, v, settings)).toEqual({ maxHeight: 360, maxBitrate: 1_000_000 })
    // a lower bitrate set in Settings still wins
    expect(qualityRequest(720, v, 3_000_000)).toEqual({ maxHeight: 720, maxBitrate: 3_000_000 })
  })
})
