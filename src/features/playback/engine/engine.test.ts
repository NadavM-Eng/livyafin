// The engine against a faked server: what it reports when it leaves a stream or one ends, and how it steps down the fallback ladder when one fails.
// @vitest-environment jsdom
import type { BaseItemDto, PlaybackInfoDto } from '@jellyfin/sdk/lib/generated-client/models'
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'

const RUNTIME_S = 1432
const OUTRO_START_S = 1283
const S = 10_000_000
const episode = (id: string): BaseItemDto => ({
  Id: id,
  Name: id,
  Type: 'Episode',
  MediaType: 'Video',
  RunTimeTicks: RUNTIME_S * S,
  MediaSources: [{ Id: id, Container: 'mp4', MediaStreams: [{ Type: 'Video', Index: 0, Codec: 'h264', Width: 1920, Height: 1080 }, { Type: 'Audio', Index: 1, Codec: 'aac' }] }],
})
const items: Record<string, BaseItemDto> = {}
const reset = () => Object.assign(items, { ep1: episode('ep1'), ep2: episode('ep2') })
reset()
/** every PlaybackInfo request: its direct play and stream copy flags */
const info: { dp: boolean; ds: boolean }[] = []
/** every backend load: its start, in seconds */
const loads: number[] = []
let backendEvents: { onFatal(e: { type: 'media' | 'network' | 'other'; detail: string; reason?: string }): void; onStartError?(d: string): void } | null = null
const progress: { ItemId: string; PositionTicks: number }[] = []

vi.mock('@jellyfin/sdk/lib/utils/api/library-api', () => ({
  getLibraryApi: () => ({ getItem: async ({ itemId }: { itemId: string }) => ({ data: items[itemId] }), getIntros: async () => ({ data: { Items: [] } }) }),
}))
vi.mock('@jellyfin/sdk/lib/utils/api/media-info-api', () => ({
  getMediaInfoApi: () => ({
    // the server's answer follows the flags: direct play when allowed, else an HLS remux (copy allowed) or transcode
    getPostedPlaybackInfo: async ({ itemId, playbackInfoDto: d }: { itemId: string; playbackInfoDto: PlaybackInfoDto }) => {
      info.push({ dp: !!d.EnableDirectPlay, ds: !!d.EnableDirectStream })
      const direct = !!d.EnableDirectPlay
      const reasons = d.EnableDirectStream ? 'ContainerNotSupported' : 'VideoCodecNotSupported'
      return {
        data: {
          PlaySessionId: `ps-${itemId}`,
          MediaSources: [
            { ...items[itemId].MediaSources![0], SupportsDirectPlay: direct, SupportsDirectStream: false, SupportsTranscoding: true, TranscodingUrl: direct ? null : `/videos/${itemId}/master.m3u8?TranscodeReasons=${reasons}` },
          ],
        },
      }
    },
  }),
}))
vi.mock('@jellyfin/sdk/lib/utils/api/media-segment-api', () => ({
  getMediaSegmentApi: () => ({
    getItemSegments: async ({ itemId }: { itemId: string }) => ({
      data: { Items: [{ Id: `outro-${itemId}`, ItemId: itemId, Type: 'Outro', StartTicks: OUTRO_START_S * S, EndTicks: (OUTRO_START_S + 97) * S }] },
    }),
  }),
}))
vi.mock('@jellyfin/sdk/lib/utils/api/session-api', () => ({
  getSessionApi: () => ({
    reportPlaybackStart: async () => ({}),
    reportPlaybackProgress: async ({ playbackProgressInfo }: { playbackProgressInfo: { ItemId: string; PositionTicks: number } }) => {
      progress.push(playbackProgressInfo)
      return {}
    },
  }),
}))
vi.mock('../../../api/session', () => ({
  getSession: () => ({
    api: { basePath: 'http://jf.test', accessToken: 'tok', authorizationHeader: 'MediaBrowser Token="tok"', deviceInfo: { id: 'dev' } },
    user: { id: 'u1' },
    userDto: { Configuration: {} },
    server: { version: '10.11.0' },
  }),
}))
vi.mock('../../../api/playback/capabilities', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../api/playback/capabilities')>()
  const caps = real.emptyCapabilities()
  caps.mse = true
  caps.fmp4 = true
  caps.containers.mp4 = true
  caps.video.h264 = { file: true, hls: true, tenBit: false, level: 52, maxWidth: 3840, maxHeight: 2160 }
  caps.audio.aac = { file: true, hls: true }
  return { ...real, detectCapabilities: async () => caps }
})
vi.mock('./queue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./queue')>()),
  createQueue: async () => ({ ok: true, entries: [{ kind: 'media', item: items.ep1 }, { kind: 'media', item: items.ep2 }] }),
}))
// no `then`: the engine awaits the backend, and a stand-in with a `then` method would read as a promise that never settles
const noop = () =>
  new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : k === 'kind' ? 'progressive' : k === 'audioTracks' ? () => [] : k === 'load' ? (_url: string, s: number) => loads.push(s) : () => null) })
vi.mock('./backends', () => ({
  createBackend: (_v: unknown, _hls: unknown, _nativeHls: unknown, events: NonNullable<typeof backendEvents>) => {
    backendEvents = events
    return noop()
  },
}))
vi.mock('../../../api/playback/platform', () => ({ bindMediaSession: () => () => {}, hasPrimaryArtwork: () => false, setMediaMetadata: () => {}, updateMediaPosition: () => {} }))

const { PlaybackEngine } = await import('./engine')
const { usePlaybackStore } = await import('./store')
const { usePrefsStore } = await import('../../../stores/preferences')
type Prefs = ReturnType<typeof usePrefsStore.getState>['values']

beforeAll(() => {
  HTMLMediaElement.prototype.play = () => Promise.resolve()
  HTMLMediaElement.prototype.pause = () => {}
  HTMLMediaElement.prototype.load = () => {}
})

interface Stopped {
  ItemId: string
  PositionTicks: number
  Failed: boolean
}

/** A fresh engine with the element's duration, a server that records what it is sent, and `prefs` for this test. */
function setup(durationS: number, prefs: Partial<Prefs> = {}, file: { status: number } = { status: 206 }) {
  const stopped: Stopped[] = []
  const requests: string[] = []
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const path = url.replace('http://jf.test', '')
    requests.push(`${init?.method ?? 'GET'} ${path}`)
    if (path === '/Sessions/Playing/Stopped') stopped.push(JSON.parse(String(init?.body)))
    // the one-byte read of the file itself (fileCheck.ts)
    if (/^\/Videos\/[^/]+\/stream\?/.test(path)) return Promise.resolve(new Response(null, { status: file.status }))
    return Promise.resolve(new Response(null, { status: 204 }))
  })
  const saved = usePrefsStore.getState().values
  usePrefsStore.setState({ values: { ...saved, ...prefs } })
  info.length = 0
  loads.length = 0
  progress.length = 0
  const engine = new PlaybackEngine()
  onTestFinished(() => {
    engine.stop(null)
    usePrefsStore.setState({ values: saved })
    vi.unstubAllGlobals()
    reset()
  })
  const v = engine.video
  Object.defineProperty(v, 'duration', { configurable: true, value: durationS })
  /** the `n`th stream has been loaded into the element (its reporter exists) */
  const loaded = async (n: number) => {
    await vi.waitFor(() => expect(info).toHaveLength(n))
    await new Promise((r) => setTimeout(r, 0))
  }
  /** the stream plays from `s` seconds: the pending start is settled, Start is sent */
  const playAt = (s: number) => {
    v.dispatchEvent(new Event('playing'))
    v.currentTime = s
  }
  return { engine, v, stopped, requests, loaded, playAt }
}

const at = (s: number) => s * S
const store = () => usePlaybackStore.getState()

describe('leaving a stream', () => {
  it('Next Up during the credits leaves the episode at its end, past the server\'s 90 % "played" mark', async () => {
    const { engine, stopped, playAt } = setup(RUNTIME_S, { showNextUpTiming: 'DURING_CREDITS', autoPlayNextUp: true, autoPlayNextDelay: 0, passOutProtection: 0 })
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await vi.waitFor(() => expect(store().segments).toHaveLength(1))
    // the credits start: the segment tick opens Next Up, whose countdown of 0 plays the next episode at once
    playAt(OUTRO_START_S + 1)
    await vi.waitFor(() => expect(store().item?.Id).toBe('ep2'), { timeout: 2000 })
    expect(stopped).toEqual([expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(RUNTIME_S), Failed: false })])
  })

  it('Next and Previous leave the entry where it is, and close its live stream', async () => {
    items.ep1.MediaSources![0].LiveStreamId = 'ls1'
    const { engine, stopped, requests, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(100)
    engine.next()
    await loaded(2)
    playAt(50)
    engine.previous()
    await loaded(3)
    expect(stopped).toEqual([
      expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(100), Failed: false }),
      expect.objectContaining({ ItemId: 'ep2', PositionTicks: at(50), Failed: false }),
    ])
    expect(requests.filter((r) => r.includes('/LiveStreams/Close'))).toEqual(['POST /LiveStreams/Close?liveStreamId=ls1'])
  })

  it('leaving while the stream still loads keeps the resume point, not 0', async () => {
    const { engine, stopped, loaded } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1', positionMs: 600_000 })
    await loaded(1)
    engine.stop('user')
    expect(stopped).toEqual([expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(600) })])
  })

  it('a seek made while the stream loads is where it is left', async () => {
    const { engine, stopped, loaded } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    engine.seekTo(300_000)
    engine.stop('user')
    expect(stopped).toEqual([expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(300) })])
  })

  it('the final error reports Failed at the position', async () => {
    const { engine, stopped, loaded, playAt } = setup(RUNTIME_S)
    // "Play with transcoding" starts at the bottom rung: the first failure is final
    await engine.start({ kind: 'item', itemId: 'ep1', forceTranscode: true })
    await loaded(1)
    playAt(200)
    engine.debugFail()
    await vi.waitFor(() => expect(store().status).toBe('error'))
    expect(stopped).toEqual([expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(200), Failed: true })])
  })

  it('a restart keeps the live stream open; stop closes it', async () => {
    items.ep1.MediaSources![0].LiveStreamId = 'ls1'
    const { engine, stopped, requests, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(40)
    engine.setQuality(720)
    await loaded(2)
    expect(stopped).toEqual([expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(40), Failed: false })])
    expect(requests.filter((r) => r.includes('/LiveStreams/Close'))).toEqual([])
    engine.stop('user')
    expect(stopped).toHaveLength(2)
    expect(requests.filter((r) => r.includes('/LiveStreams/Close'))).toEqual(['POST /LiveStreams/Close?liveStreamId=ls1'])
  })

  it('an item that ends sends Progress at its duration', async () => {
    const { engine, v, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(RUNTIME_S - 1)
    v.dispatchEvent(new Event('ended'))
    await vi.waitFor(() => expect(progress).toContainEqual(expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(RUNTIME_S) })))
  })

  it('an element without a duration (Live TV) uses the runtime; Next Up without either leaves the position', async () => {
    const first = setup(Infinity)
    await first.engine.start({ kind: 'item', itemId: 'ep1' })
    await first.loaded(1)
    first.playAt(10)
    first.v.dispatchEvent(new Event('ended'))
    await vi.waitFor(() => expect(progress).toContainEqual(expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(RUNTIME_S) })))
    first.engine.stop(null)

    delete items.ep1.RunTimeTicks
    const { engine, stopped, playAt } = setup(Infinity, { showNextUpTiming: 'DURING_CREDITS', autoPlayNextUp: true, autoPlayNextDelay: 0, passOutProtection: 0 })
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await vi.waitFor(() => expect(store().segments).toHaveLength(1))
    playAt(OUTRO_START_S + 1)
    await vi.waitFor(() => expect(store().item?.Id).toBe('ep2'), { timeout: 2000 })
    expect(stopped).toEqual([expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(OUTRO_START_S + 1) })])
  })

  it('sends exactly one Stopped per stream left', async () => {
    const { engine, stopped, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(20)
    engine.setQuality(720)
    await loaded(2)
    playAt(30)
    engine.next()
    await loaded(3)
    playAt(5)
    engine.stop('user')
    engine.stop('user')
    expect(stopped.map((s) => [s.ItemId, s.PositionTicks])).toEqual([
      ['ep1', at(20)],
      ['ep1', at(30)],
      ['ep2', at(5)],
    ])
  })
})

describe('a stream that fails', () => {
  const fatal = (detail = 'bad') => backendEvents?.onFatal({ type: 'media', detail })
  const flags = () => info.map((i) => [i.dp, i.ds])

  it('a file gone from the server errors at once, without going down the ladder', async () => {
    const { engine, stopped, loaded, playAt } = setup(RUNTIME_S, {}, { status: 404 })
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(60)
    fatal()
    await vi.waitFor(() => expect(store().status).toBe('error'))
    expect(store().error).toEqual({ kind: 'unavailable', detail: 'the file is not on the server' })
    expect(store().fallbackPath).toEqual([{ method: 'DirectPlay', reason: 'file-missing' }])
    expect(info).toHaveLength(1)
    expect(stopped).toEqual([expect.objectContaining({ ItemId: 'ep1', PositionTicks: at(60), Failed: true })])
  })

  it("hls.js's first failed segment is enough to find the file gone", async () => {
    const { engine, loaded } = setup(RUNTIME_S, {}, { status: 404 })
    await engine.start({ kind: 'item', itemId: 'ep1', forceTranscode: true })
    await loaded(1)
    backendEvents?.onStartError?.('segment 0')
    await vi.waitFor(() => expect(store().status).toBe('error'))
    expect(store().error?.kind).toBe('unavailable')
    expect(store().fallbackPath).toEqual([{ method: 'Transcode', reason: 'file-missing' }])
    expect(info).toHaveLength(1)
  })

  it('a stream that never starts steps down one rung', async () => {
    const timers: (() => void)[] = []
    const realSetTimeout = globalThis.setTimeout
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms === 20_000) return timers.push(fn)
      return realSetTimeout(fn, ms)
    }) as typeof setTimeout)
    onTestFinished(() => {
      vi.restoreAllMocks()
    })
    const { engine, v, loaded } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    // asked to play, no data: the start timer fires
    Object.defineProperty(v, 'paused', { configurable: true, value: false })
    timers.at(-1)?.()
    await loaded(2)
    expect(flags()).toEqual([[true, true], [false, true]])
    expect(store().fallbackPath).toEqual([{ method: 'DirectPlay', reason: 'start-timeout', detail: 'no playable data' }])
  })

  it('an audio track the element cannot switch to in place goes to the remux', async () => {
    items.ep1.MediaSources![0].MediaStreams!.push({ Type: 'Audio', Index: 2, Codec: 'aac', Language: 'jpn' })
    const { engine, v, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(10)
    engine.setAudio(2)
    await loaded(2)
    v.dispatchEvent(new Event('loadedmetadata'))
    await loaded(3)
    expect(flags()).toEqual([[true, true], [true, true], [false, true]])
    expect(store().fallbackPath).toEqual([{ method: 'DirectPlay', reason: 'track-activation', detail: 'audio index 2 cannot be selected in place' }])
  })

  it('a chosen picture the server would re-encode goes back to the first picture, the ladder untouched', async () => {
    items.ep1.MediaSources![0].MediaStreams!.push({ Type: 'Video', Index: 2, Codec: 'h264', Width: 1280, Height: 720 })
    const { useToastStore } = await import('../../../app/toast')
    const toasts = useToastStore.getState().toasts.length
    const { engine, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(10)
    engine.setVideo(2)
    await loaded(2)
    expect(store().videoIndex).toBe(2)
    fatal()
    await loaded(3)
    expect(flags()).toEqual([[true, true], [false, true], [true, true]])
    expect(store().videoIndex).toBe(null)
    expect(store().fallbackPath).toEqual([])
    expect(useToastStore.getState().toasts.length).toBe(toasts + 1)
  })

  it('walks direct play, remux, transcode, then names every step; one failure counts once per stream', async () => {
    const { engine, stopped, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(10)
    fatal()
    fatal()
    await loaded(2)
    playAt(12)
    fatal()
    await loaded(3)
    playAt(14)
    fatal()
    await vi.waitFor(() => expect(store().status).toBe('error'))
    expect(flags()).toEqual([[true, true], [false, true], [false, false]])
    expect(store().error).toEqual({ kind: 'playback-failed', detail: 'DirectPlay (media-error) -> Transcode (media-error) -> Transcode (media-error): bad' })
    expect(stopped.map((s) => [s.PositionTicks, s.Failed])).toEqual([
      [at(10), false],
      [at(12), false],
      [at(14), true],
    ])
  })

  it('a restart resumes where the stream was, or at its start point when it had barely moved', async () => {
    const { engine, loaded, playAt } = setup(RUNTIME_S)
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await loaded(1)
    playAt(200)
    fatal()
    await loaded(2)
    expect(loads).toEqual([0, 200])

    loads.length = 0
    info.length = 0
    await engine.start({ kind: 'item', itemId: 'ep1', positionMs: 600_000 })
    await loaded(1)
    playAt(0.3)
    fatal()
    await loaded(2)
    expect(loads).toEqual([600, 600])
  })
})
