// Choosing among a title's video tracks (web addition, Jellyfin 12): which tracks this browser can take as a remux with the picture copied, and the stream address that asks the server for one.
import type { MediaSourceInfo, MediaStream } from '@jellyfin/sdk/lib/generated-client/models'
import type { Capabilities, VideoCodecCaps } from '../../../api/playback/capabilities'

/** The file's first video stream: what direct play, the in-browser reader and the server's default all show. */
export function firstVideoIndex(source: MediaSourceInfo | null | undefined): number | null {
  return source?.MediaStreams?.find((s) => s.Type === 'Video')?.Index ?? null
}

const CODECS: Record<string, 'h264' | 'hevc' | 'av1' | 'vp9'> = { h264: 'h264', avc: 'h264', hevc: 'hevc', h265: 'hevc', av1: 'av1', vp9: 'vp9' }
const HDR10 = new Set(['HDR10', 'HDR10Plus', 'DOVIWithHDR10', 'DOVIWithHDR10Plus'])
const HLG = new Set(['HLG', 'DOVIWithHLG'])
const SDR = new Set(['SDR', 'Unknown', 'DOVIWithSDR'])

/**
 * Whether the server can send this video stream with the picture copied into the player's HLS stream: the codec
 * goes through the media source here, and its bit depth, size and range are ones this browser plays. Anything else
 * would make the server re-encode the picture, which the owner's rule forbids, so such a track is not offered.
 */
export function videoTrackPlayable(stream: MediaStream, caps: Capabilities | null): boolean {
  const key = CODECS[(stream.Codec ?? '').toLowerCase()]
  if (!caps || !key) return false
  const c: VideoCodecCaps = caps.video[key]
  if (!c.hls || (key !== 'h264' && key !== 'hevc' && !caps.fmp4)) return false
  if ((stream.BitDepth ?? 8) > 8 && !c.tenBit) return false
  if (c.maxWidth > 0 && ((stream.Width ?? 0) > c.maxWidth || (stream.Height ?? 0) > c.maxHeight)) return false
  const range = stream.VideoRangeType ?? 'SDR'
  if (SDR.has(range)) return true
  const hdr = caps.hdr
  if (!hdr.display && !hdr.toneMapsToSdr) return false
  if (HDR10.has(range)) return key === 'hevc' ? hdr.hevcHdr10 : key === 'av1' ? hdr.av1Hdr10 : key === 'vp9' && hdr.vp9Hdr10
  if (HLG.has(range)) return key === 'hevc' ? hdr.hevcHlg : key === 'av1' && hdr.av1Hlg
  return false
}

/** The server's stream address asking for one video stream (its encoder maps exactly that stream). */
export function withVideoStream(url: string, index: number): string {
  return `${url}${url.includes('?') ? '&' : '?'}VideoStreamIndex=${index}`
}
