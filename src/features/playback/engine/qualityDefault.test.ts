// Owner's rule for the Quality menu: every film starts on Auto. A size picked for one film is not carried to the next episode, the next film or a fresh start (the engine, with the server's answers faked).
// @vitest-environment jsdom
import type { BaseItemDto, PlaybackInfoDto } from '@jellyfin/sdk/lib/generated-client/models'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const film = (id: string, name: string): BaseItemDto => ({
  Id: id,
  Name: name,
  Type: 'Episode',
  MediaType: 'Video',
  RunTimeTicks: 600_000_000,
  MediaSources: [{ Id: id, Container: 'mp4', MediaStreams: [{ Type: 'Video', Index: 0, Codec: 'h264', Width: 1920, Height: 1080 }, { Type: 'Audio', Index: 1, Codec: 'aac' }] }],
})
const items: Record<string, BaseItemDto> = { ep1: film('ep1', 'One'), ep2: film('ep2', 'Two') }
/** Every PlaybackInfo the engine sends, in order. */
const asked: PlaybackInfoDto[] = []

vi.mock('@jellyfin/sdk/lib/utils/api/library-api', () => ({
  getLibraryApi: () => ({
    getItem: async ({ itemId }: { itemId: string }) => ({ data: items[itemId] }),
    getIntros: async () => ({ data: { Items: [] } }),
  }),
}))
vi.mock('@jellyfin/sdk/lib/utils/api/media-info-api', () => ({
  getMediaInfoApi: () => ({
    getPostedPlaybackInfo: async ({ itemId, playbackInfoDto }: { itemId: string; playbackInfoDto: PlaybackInfoDto }) => {
      asked.push(playbackInfoDto)
      const source = items[itemId].MediaSources![0]
      return { data: { PlaySessionId: `ps${asked.length}`, MediaSources: [{ ...source, SupportsDirectPlay: true, SupportsDirectStream: true, SupportsTranscoding: true }] } }
    },
  }),
}))
vi.mock('@jellyfin/sdk/lib/utils/api/media-segment-api', () => ({ getMediaSegmentApi: () => ({ getItemSegments: async () => ({ data: { Items: [] } }) }) }))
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
// a two-episode queue: the next episode comes through the same path as any next title
vi.mock('./queue', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./queue')>()),
  createQueue: async () => ({ ok: true, entries: [{ kind: 'media', item: items.ep1 }, { kind: 'media', item: items.ep2 }] }),
}))
// no `then`: the engine awaits the backend, and a stand-in with a `then` method would read as a promise that never settles
const noop = () => new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : k === 'kind' ? 'progressive' : k === 'audioTracks' ? () => [] : () => null) })
vi.mock('./backends', () => ({ createBackend: () => noop() }))
vi.mock('../../../api/playback/reporting', () => ({ ProgressReporter: class { constructor() { return noop() } } }))
vi.mock('../../../api/playback/platform', () => ({ bindMediaSession: () => () => {}, hasPrimaryArtwork: () => false, setMediaMetadata: () => {}, updateMediaPosition: () => {} }))

const { PlaybackEngine } = await import('./engine')
const { usePlaybackStore } = await import('./store')

/** The height cap a PlaybackInfo asks for (the HLS profile's Height rule), or null. */
const heightCap = (dto: PlaybackInfoDto) =>
  dto.DeviceProfile?.TranscodingProfiles?.find((p) => p.Type === 'Video' && p.Protocol === 'hls')?.Conditions?.find((c) => c.Property === 'Height')?.Value ?? null
const original = (dto: PlaybackInfoDto) => ({ bitrate: dto.MaxStreamingBitrate, height: heightCap(dto) })
const settingsBitrate = 100 * 1024 * 1024

beforeAll(() => {
  HTMLMediaElement.prototype.play = () => Promise.resolve()
  HTMLMediaElement.prototype.pause = () => {}
  HTMLMediaElement.prototype.load = () => {}
})
afterEach(() => {
  asked.length = 0
})

describe('Quality: the default is Auto', () => {
  it('720p for one episode; the next episode and a fresh start of the same one ask for the original stream', async () => {
    const engine = new PlaybackEngine()
    await engine.start({ kind: 'item', itemId: 'ep1' })
    await vi.waitFor(() => expect(asked).toHaveLength(1))
    expect(original(asked[0])).toEqual({ bitrate: settingsBitrate, height: null })
    expect(usePlaybackStore.getState().quality).toBeNull()

    engine.setQuality(720)
    await vi.waitFor(() => expect(asked).toHaveLength(2))
    expect(original(asked[1])).toEqual({ bitrate: 5_000_000, height: '720' })
    expect(usePlaybackStore.getState().quality).toBe(720)

    engine.next()
    await vi.waitFor(() => expect(asked).toHaveLength(3))
    expect(usePlaybackStore.getState().item?.Id).toBe('ep2')
    expect(original(asked[2])).toEqual({ bitrate: settingsBitrate, height: null })
    expect(usePlaybackStore.getState().quality).toBeNull()

    engine.setQuality(480)
    await vi.waitFor(() => expect(asked).toHaveLength(4))
    await engine.start({ kind: 'item', itemId: 'ep2' })
    await vi.waitFor(() => expect(asked).toHaveLength(5))
    expect(original(asked[4])).toEqual({ bitrate: settingsBitrate, height: null })
    expect(usePlaybackStore.getState().quality).toBeNull()
    engine.stop(null)
  })
})
