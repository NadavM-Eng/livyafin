// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createBackend } from './backends'
import { ProgressReporter } from '../../../api/playback/reporting'
import { activeCues } from './subtitles/cues'

// a stand-in for hls.js that records when the module is loaded and when it attaches to the element
const hlsLoaded = vi.hoisted(() => ({ count: 0, attached: 0 }))
vi.mock('hls.js', () => {
  hlsLoaded.count++
  class FakeHls {
    static isSupported = () => true
    static Events = { FRAG_LOADED: 'f', ERROR: 'e' }
    static ErrorTypes = {}
    static ErrorDetails = {}
    config = { startPosition: -1 }
    on() {}
    attachMedia() {
      hlsLoaded.attached++
    }
    loadSource() {}
    destroy() {}
  }
  return { default: FakeHls }
})

describe('activeCues', () => {
  it('keeps a long cue that overlaps more than 50 later cues', () => {
    const cues = [{ startMs: 0, endMs: 600_000, text: 'sign' }]
    for (let i = 0; i < 120; i++) cues.push({ startMs: 1000 + i * 1000, endMs: 1500 + i * 1000, text: `l${i}` })
    expect(activeCues(cues, 100_200).map((c) => c.text)).toEqual(['sign', 'l99'])
  })
})

describe('NativeBackend start seek', () => {
  it('a destroyed backend does not seek the next stream', async () => {
    const video = document.createElement('video')
    vi.spyOn(video, 'load').mockImplementation(() => undefined)
    const seeks: number[] = []
    Object.defineProperty(video, 'currentTime', { get: () => seeks.at(-1) ?? 0, set: (v: number) => {
        seeks.push(v)
      },
      configurable: true })
    const a = await createBackend(video, false, false, { onFatal: () => undefined })
    a.load('http://x/a', 400)
    a.destroy()
    const b = await createBackend(video, false, false, { onFatal: () => undefined })
    b.load('http://x/b', 0)
    video.dispatchEvent(new Event('loadedmetadata'))
    expect(seeks).toEqual([])
    // and a live backend still applies its own start seek
    b.destroy()
    const c = await createBackend(video, false, false, { onFatal: () => undefined })
    c.load('http://x/c', 12)
    video.dispatchEvent(new Event('loadedmetadata'))
    expect(seeks).toEqual([12])
  })
})

describe('hls.js', () => {
  it('is loaded only for a stream that needs it, and touches the element only when it loads', async () => {
    const video = document.createElement('video')
    vi.spyOn(video, 'load').mockImplementation(() => undefined)
    await createBackend(video, false, false, { onFatal: () => undefined })
    expect(hlsLoaded.count).toBe(0)
    const b = await createBackend(video, true, false, { onFatal: () => undefined })
    expect(hlsLoaded.count).toBe(1)
    expect(b.kind).toBe('hlsjs')
    expect(hlsLoaded.attached).toBe(0)
    b.load('http://x/master.m3u8', 0)
    expect(hlsLoaded.attached).toBe(1)
  })
})

describe('ProgressReporter after release', () => {
  it('sends no Progress for a released session', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
    vi.stubGlobal('fetch', fetchSpy)
    const post = vi.fn(() => Promise.resolve({}))
    const api = {
      basePath: 'http://srv',
      authorizationHeader: 'MediaBrowser Token="x"',
      deviceInfo: { id: 'd' },
      axiosInstance: { request: post },
      configuration: {},
    }
    const r = new ProgressReporter(
      api as never,
      () => ({ itemId: 'i', mediaSourceId: null, playMethod: 'DirectPlay', audioStreamIndex: 1, subtitleStreamIndex: null, playSessionId: 'p', liveStreamId: null }),
      { positionMs: () => 5000, isPaused: () => false, isMuted: () => false, volume: () => 1 },
    )
    r.release({ failed: true })
    r.report()
    await Promise.resolve()
    expect(post).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('ends a transcoded session with exactly one DELETE /Videos/ActiveEncodings', () => {
    const fetchSpy = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response(null, { status: 204 })))
    vi.stubGlobal('fetch', fetchSpy)
    const api = { basePath: 'http://srv', authorizationHeader: 'MediaBrowser Token="x"', deviceInfo: { id: 'd' } }
    const r = new ProgressReporter(
      api as never,
      () => ({ itemId: 'i', mediaSourceId: null, playMethod: 'Transcode', audioStreamIndex: 1, subtitleStreamIndex: null, playSessionId: 'p', liveStreamId: null }),
      { positionMs: () => 5000, isPaused: () => false, isMuted: () => false, volume: () => 1 },
    )
    r.release()
    r.release()
    const deletes = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url)
    expect(deletes).toEqual(['http://srv/Videos/ActiveEncodings?deviceId=d&playSessionId=p'])
    vi.unstubAllGlobals()
  })
})

describe('subtitle URLs without the query token', () => {
  it('drops ApiKey / api_key only when a header is sent', async () => {
    const { withoutApiKey } = await import('./subtitles/loader')
    const a = { authorization: 'MediaBrowser Token="x"' }
    expect(withoutApiKey('http://s/Videos/1/Stream.js?ApiKey=abc', a)).toBe('http://s/Videos/1/Stream.js')
    expect(withoutApiKey('http://s/x.ass?api_key=abc&foo=1', a)).toBe('http://s/x.ass?foo=1')
    expect(withoutApiKey('http://s/x.vtt?foo=1&ApiKey=abc', a)).toBe('http://s/x.vtt?foo=1')
    expect(withoutApiKey('http://s/x.vtt?ApiKey=abc', { authorization: null })).toBe('http://s/x.vtt?ApiKey=abc')
  })
})
