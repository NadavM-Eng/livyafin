// Which of a title's video tracks the player offers, and the stream address that asks the server for one.
import type { MediaSourceInfo, MediaStream } from '@jellyfin/sdk/lib/generated-client/models'
import { describe, expect, it } from 'vitest'
import { emptyCapabilities } from '../../../api/playback/capabilities'
import { firstVideoIndex, videoTrackPlayable, withVideoStream } from './videoTracks'

/** Desktop Chromium on an SDR display: H.264 8-bit and HEVC 10-bit through the media source, no HEVC HDR decode. */
function chromium() {
  const c = emptyCapabilities()
  c.mse = true
  c.fmp4 = true
  c.video.h264 = { file: true, hls: true, tenBit: false, level: 52, maxWidth: 3840, maxHeight: 2160 }
  c.video.hevc = { file: true, hls: true, tenBit: true, level: 183, maxWidth: 7680, maxHeight: 4320 }
  c.hdr.toneMapsToSdr = true
  return c
}

const video = (s: Partial<MediaStream>): MediaStream => ({ Type: 'Video', Codec: 'h264', Width: 1920, Height: 1080, BitDepth: 8, VideoRangeType: 'SDR', ...s })

describe('video tracks', () => {
  it('offers a second picture only when the server can copy it into the player', () => {
    const caps = chromium()
    expect(videoTrackPlayable(video({}), caps)).toBe(true)
    expect(videoTrackPlayable(video({ Codec: 'hevc', BitDepth: 10 }), caps)).toBe(true)
    // 10-bit H.264, a codec the media source does not take, a size above the decoder's, an HDR range it cannot show
    expect(videoTrackPlayable(video({ BitDepth: 10 }), caps)).toBe(false)
    expect(videoTrackPlayable(video({ Codec: 'mpeg2video' }), caps)).toBe(false)
    expect(videoTrackPlayable(video({ Width: 7680, Height: 4320 }), caps)).toBe(false)
    expect(videoTrackPlayable(video({ Codec: 'hevc', BitDepth: 10, VideoRangeType: 'HDR10' }), caps)).toBe(false)
    caps.hdr.hevcHdr10 = true
    expect(videoTrackPlayable(video({ Codec: 'hevc', BitDepth: 10, VideoRangeType: 'HDR10' }), caps)).toBe(true)
    expect(videoTrackPlayable(video({ Codec: 'hevc', BitDepth: 10, VideoRangeType: 'DOVI' }), caps)).toBe(false)
    expect(videoTrackPlayable(video({}), null)).toBe(false)
  })

  it('knows the first picture and names the chosen one in the stream address', () => {
    const source: MediaSourceInfo = { MediaStreams: [{ Type: 'Audio', Index: 0 }, video({ Index: 1 }), video({ Index: 2 })] }
    expect(firstVideoIndex(source)).toBe(1)
    expect(firstVideoIndex({ MediaStreams: [] })).toBeNull()
    expect(withVideoStream('/videos/1/master.m3u8?MediaSourceId=1', 2)).toBe('/videos/1/master.m3u8?MediaSourceId=1&VideoStreamIndex=2')
    expect(withVideoStream('/videos/1/stream', 2)).toBe('/videos/1/stream?VideoStreamIndex=2')
  })
})
