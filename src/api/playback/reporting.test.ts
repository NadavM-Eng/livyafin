// Pins the reporting requests the server sees from the video player and from the music player: order, times, bodies.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgressReporter, type ReportState } from './reporting'

type Sent = { at: number; method: string; path: string; body?: unknown }

let sent: Sent[] = []
let t0 = 0
const record = (method: string, url: string, body: unknown) =>
  sent.push({ at: Date.now() - t0, method: method.toUpperCase(), path: url.replace('http://srv', ''), ...(body ? { body: JSON.parse(String(body)) } : {}) })

// the SDK's calls go through axiosInstance.request, the keepalive ones through fetch
const api = {
  basePath: 'http://srv',
  authorizationHeader: 'MediaBrowser Token="x"',
  deviceInfo: { id: 'd' },
  configuration: { basePath: 'http://srv' },
  axiosInstance: {
    defaults: {},
    request: (cfg: { method: string; url: string; data?: unknown }) => {
      record(cfg.method, cfg.url, cfg.data)
      return Promise.resolve({ data: undefined })
    },
  },
} as never

beforeEach(() => {
  vi.useFakeTimers()
  t0 = Date.now()
  sent = []
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    record(init.method ?? 'GET', url, init.body)
    return Promise.resolve(new Response(null, { status: 204 }))
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const at = (ms: number) => vi.advanceTimersByTimeAsync(ms - (Date.now() - t0))

/** One request per line: when, what, and the fields that change from report to report. */
const line = ({ at, method, path, body }: Sent) => {
  const b = body as Record<string, unknown> | undefined
  const fields = b
    ? [
        b.ItemId,
        b.PositionTicks != null && `${Number(b.PositionTicks) / 1e7}s`,
        b.IsPaused != null && (b.IsPaused ? 'paused' : 'playing'),
        'AudioStreamIndex' in b && `tracks ${b.AudioStreamIndex}/${b.SubtitleStreamIndex}`,
      ].filter(Boolean)
    : []
  return [at, method, path, ...fields].join(' ')
}
const bodyOf = (path: string) => sent.find((s) => s.path === path)?.body

describe('video reporting', () => {
  it('Start, Progress every 5 s and on each change, Stopped, then the encoder and the live stream', async () => {
    let positionMs = 0
    let paused = false
    const state: ReportState = { itemId: 'v', mediaSourceId: 'src', playMethod: 'Transcode', audioStreamIndex: 1, subtitleStreamIndex: -1, playSessionId: 'ps', liveStreamId: 'live' }
    const r = new ProgressReporter(
      api,
      () => state,
      { positionMs: () => positionMs, isPaused: () => paused, isMuted: () => false, volume: () => 0.5 },
    )
    positionMs = 1000
    r.onPlayingChanged(true)
    await at(11_000)
    positionMs = 12_000
    paused = true
    r.onPlayingChanged(false)
    await at(13_000)
    // an in-place track switch
    state.audioStreamIndex = 3
    state.subtitleStreamIndex = 4
    r.report()
    await at(14_000)
    positionMs = 40_000
    r.report()
    await at(15_000)
    r.onEnded(60_000)
    await at(16_000)
    r.release({ positionMs: 61_000, closeLiveStream: true })
    await at(30_000)
    expect(sent.map(line)).toEqual([
      '0 POST /Sessions/Playing v playing tracks 1/null',
      '5000 POST /Sessions/Playing/Progress v 1s playing tracks 1/null',
      '10000 POST /Sessions/Playing/Progress v 1s playing tracks 1/null',
      '11000 POST /Sessions/Playing/Progress v 12s paused tracks 1/null',
      '13000 POST /Sessions/Playing/Progress v 12s paused tracks 3/4',
      '14000 POST /Sessions/Playing/Progress v 40s paused tracks 3/4',
      '15000 POST /Sessions/Playing/Progress v 40s paused tracks 3/4',
      '15000 POST /Sessions/Playing/Progress v 60s paused tracks 3/4',
      '16000 POST /Sessions/Playing/Stopped v 61s',
      '16000 DELETE /Videos/ActiveEncodings?deviceId=d&playSessionId=ps',
      '16000 POST /LiveStreams/Close?liveStreamId=live',
    ])
    expect(bodyOf('/Sessions/Playing')).toEqual({
      ItemId: 'v',
      MediaSourceId: 'src',
      CanSeek: true,
      IsPaused: false,
      IsMuted: false,
      VolumeLevel: 50,
      PlayMethod: 'Transcode',
      RepeatMode: 'RepeatNone',
      PlaybackOrder: 'Default',
      AudioStreamIndex: 1,
      SubtitleStreamIndex: null,
      PlaySessionId: 'ps',
      LiveStreamId: 'live',
    })
    expect(bodyOf('/Sessions/Playing/Stopped')).toEqual({
      ItemId: 'v',
      MediaSourceId: 'src',
      PositionTicks: 610_000_000,
      Failed: false,
      PlaySessionId: 'ps',
      LiveStreamId: 'live',
    })
  })

  it('sends Stopped also when Start never went out', async () => {
    const r = new ProgressReporter(
      api,
      () => ({ itemId: 'v', mediaSourceId: null, playMethod: 'DirectPlay', audioStreamIndex: null, subtitleStreamIndex: null, playSessionId: 'ps', liveStreamId: null }),
      { positionMs: () => 0, isPaused: () => true, isMuted: () => false, volume: () => 1 },
    )
    r.release()
    await at(10_000)
    expect(sent.map(line)).toEqual(['0 POST /Sessions/Playing/Stopped v 0s'])
  })
})

describe('music reporting', () => {
  // what musicService does with the reporter (src/features/music/service/musicService.ts)
  function musicPlayer(transcode: boolean) {
    const p = { itemId: 'a', positionMs: 0, paused: true, hasStream: true }
    const r = new ProgressReporter(
      api,
      () => (p.hasStream ? { itemId: p.itemId, playMethod: transcode ? 'Transcode' : 'DirectPlay', playSessionId: 'ms' } : null),
      { positionMs: () => p.positionMs, isPaused: () => p.paused, isMuted: () => false },
    )
    return {
      p,
      playing: () => r.onPlayingChanged(true),
      paused: () => r.onPlayingChanged(false),
      seekTo: (ms: number) => r.report(ms),
      ended: (durationMs: number) => r.report(durationMs),
      stop: () => r.release({ startedOnly: true }),
    }
  }

  it('one session across tracks: Start, Progress every 5 s and on each change, Stopped', async () => {
    const m = musicPlayer(true)
    m.paused()
    m.p.paused = false
    m.p.positionMs = 500
    m.playing()
    await at(11_000)
    m.p.itemId = 'b'
    m.p.positionMs = 0
    m.playing()
    await at(12_000)
    m.p.positionMs = 1000
    m.p.paused = true
    m.paused()
    await at(13_000)
    m.seekTo(30_000)
    await at(14_000)
    m.ended(200_000)
    await at(15_000)
    m.p.positionMs = 200_000
    m.stop()
    await at(30_000)
    // Stopped, then the encoder, as the video player sends them (the music player used to send the encoder first;
    // both go out in the same moment)
    expect(sent.map(line)).toEqual([
      '0 POST /Sessions/Playing a playing',
      '5000 POST /Sessions/Playing/Progress a 0.5s playing',
      '10000 POST /Sessions/Playing/Progress a 0.5s playing',
      '12000 POST /Sessions/Playing/Progress b 1s paused',
      '13000 POST /Sessions/Playing/Progress b 30s paused',
      '14000 POST /Sessions/Playing/Progress b 200s paused',
      '15000 POST /Sessions/Playing/Progress b 1s paused',
      '15000 POST /Sessions/Playing/Stopped b 200s',
      '15000 DELETE /Videos/ActiveEncodings?deviceId=d&playSessionId=ms',
    ])
    // the music player leaves out the volume, the media source, the stream indexes and the live stream
    expect(bodyOf('/Sessions/Playing')).toEqual({
      ItemId: 'a',
      CanSeek: true,
      IsPaused: false,
      IsMuted: false,
      PlayMethod: 'Transcode',
      RepeatMode: 'RepeatNone',
      PlaybackOrder: 'Default',
      PlaySessionId: 'ms',
    })
    expect(bodyOf('/Sessions/Playing/Stopped')).toEqual({ ItemId: 'b', PositionTicks: 2_000_000_000, Failed: false, PlaySessionId: 'ms' })
  })

  it('sends no Stopped for a session that never played', async () => {
    const m = musicPlayer(true)
    m.stop()
    await at(10_000)
    expect(sent.map(line)).toEqual(['0 DELETE /Videos/ActiveEncodings?deviceId=d&playSessionId=ms'])
  })

  it('reports nothing while there is no stream', async () => {
    const m = musicPlayer(false)
    m.p.hasStream = false
    m.playing()
    await at(6000)
    m.p.hasStream = true
    m.p.positionMs = 7000
    m.p.paused = false
    m.playing()
    await at(8000)
    m.stop()
    await at(10_000)
    expect(sent.map(line)).toEqual(['6000 POST /Sessions/Playing a playing', '8000 POST /Sessions/Playing/Stopped a 7s'])
  })
})
