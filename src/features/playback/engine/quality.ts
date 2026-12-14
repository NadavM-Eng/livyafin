// The player's Quality list (owner decision d13, YouTube's order): which sizes a film offers, their labels, and what each asks the server for.
import type { MediaStream } from '@jellyfin/sdk/lib/generated-client/models'
import { resolutionString } from '../../../lib/format'

export interface QualityStep {
  height: number
  /** YouTube's small mark beside the size */
  badge: '4K' | 'HD' | null
  /** the bitrate the server is asked for when it converts to this size (bits per second) */
  bitrate: number
}

/** Highest first, as YouTube lists them. */
export const QUALITY_STEPS: readonly QualityStep[] = [
  { height: 2160, badge: '4K', bitrate: 40_000_000 },
  { height: 1440, badge: 'HD', bitrate: 20_000_000 },
  { height: 1080, badge: 'HD', bitrate: 10_000_000 },
  { height: 720, badge: null, bitrate: 5_000_000 },
  { height: 480, badge: null, bitrate: 2_000_000 },
  { height: 360, badge: null, bitrate: 1_000_000 },
]

/** The size class of a picture, by width as well, so a 1920x800 film counts as 1080p (0 when unknown). */
export function sizeClass(width: number | null | undefined, height: number | null | undefined): number {
  if (!width || !height) return 0
  const s = resolutionString(width, height, false)
  return s === '8K' ? 4320 : s === '4K' ? 2160 : parseInt(s, 10) || 0
}

/** The sizes a film offers: none above its own. */
export function qualitySteps(video: MediaStream | null | undefined): QualityStep[] {
  const own = sizeClass(video?.Width, video?.Height)
  return QUALITY_STEPS.filter((s) => s.height <= own)
}

/** "720p", or "720p60" for a film of 50 or 60 frames a second, as YouTube writes it. */
export function qualityLabel(height: number, fps?: number | null): string {
  return `${height}p${fps && fps >= 48 ? Math.round(fps) : ''}`
}

/**
 * What a choice asks the server for. Auto (null) and the film's own size play the file untouched: the bitrate the
 * person set in Settings and no size cap. A smaller size caps the picture's height and the bitrate, which makes the
 * server convert the picture.
 */
export function qualityRequest(height: number | null, video: MediaStream | null | undefined, settingsBitrate: number): { maxHeight: number | null; maxBitrate: number } {
  const step = QUALITY_STEPS.find((s) => s.height === height)
  if (!step || step.height >= sizeClass(video?.Width, video?.Height)) return { maxHeight: null, maxBitrate: settingsBitrate }
  return { maxHeight: step.height, maxBitrate: Math.min(settingsBitrate, step.bitrate) }
}
