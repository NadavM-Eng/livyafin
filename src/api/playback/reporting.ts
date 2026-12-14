// Session reporting, port of W/util/TrackActivityPlaybackListener.kt (spec 05 §5), for the video and the music
// player. One reporter per reporting session: Start on the first `playing`, Progress every 5 s (fixed delay, also
// while paused) and on pause/resume/seek/track change, Stopped on every exit path. Stopped is sent with
// `fetch(keepalive)` so it also survives tab close (sendBeacon cannot carry the Authorization header).
import type { Api } from '@jellyfin/sdk'
import type { PlayMethod } from '@jellyfin/sdk/lib/generated-client/models'
import { getSessionApi } from '@jellyfin/sdk/lib/utils/api/session-api'
import { msToTicks } from '../../lib/format'

export const PROGRESS_INTERVAL_MS = 5000

/** Read before every report. The music player leaves the optional fields (and the volume) out of its reports. */
export interface ReportState {
  itemId: string
  playMethod: PlayMethod
  playSessionId: string | null
  mediaSourceId?: string | null
  audioStreamIndex?: number | null
  subtitleStreamIndex?: number | null
  liveStreamId?: string | null
}

export interface PlayerProbe {
  positionMs(): number
  isPaused(): boolean
  isMuted(): boolean
  volume?(): number
}

const nonNegative = (i: number | null | undefined) => (i == null || i >= 0 ? i : null)

export class ProgressReporter {
  private api: Api
  private probe: PlayerProbe
  private state: () => ReportState | null
  private last: ReportState | null = null
  private started = false
  private released = false
  private timer: ReturnType<typeof setTimeout> | null = null
  /** last successful report, for the debug page */
  lastReport: { kind: 'start' | 'progress' | 'stopped'; positionMs: number; at: number } | null = null

  constructor(api: Api, state: () => ReportState | null, probe: PlayerProbe) {
    this.api = api
    this.state = state
    this.probe = probe
  }

  /** `onIsPlayingChanged`. */
  onPlayingChanged(isPlaying: boolean) {
    if (this.released) return
    if (this.started) void this.progress()
    else if (isPlaying) void this.start()
  }

  /** Progress now, once started: seek done, track switched in place (web additions), music track end. */
  report(positionMs?: number) {
    if (this.started && !this.released) void this.progress(positionMs)
  }

  /** `STATE_ENDED`: progress at the duration. */
  onEnded(durationMs: number) {
    if (!this.released) void this.progress(durationMs)
  }

  /** The state now, remembered for a Stopped sent while there is none (music between two queues). */
  private read() {
    const s = this.state()
    if (s) this.last = s
    return s
  }

  private common(s: ReportState) {
    return {
      ItemId: s.itemId,
      MediaSourceId: s.mediaSourceId,
      CanSeek: true,
      IsPaused: this.probe.isPaused(),
      IsMuted: this.probe.isMuted(),
      VolumeLevel: this.probe.volume ? Math.round(this.probe.volume() * 100) : undefined,
      PlayMethod: s.playMethod,
      RepeatMode: 'RepeatNone' as const,
      PlaybackOrder: 'Default' as const,
      AudioStreamIndex: nonNegative(s.audioStreamIndex),
      SubtitleStreamIndex: nonNegative(s.subtitleStreamIndex),
      PlaySessionId: s.playSessionId,
      LiveStreamId: s.liveStreamId,
    }
  }

  private async start() {
    const s = this.read()
    if (!s) return
    this.started = true
    try {
      await getSessionApi(this.api).reportPlaybackStart({ playbackStartInfo: this.common(s) })
      this.lastReport = { kind: 'start', positionMs: this.probe.positionMs(), at: Date.now() }
    } catch {
      // reporting is best effort (upstream logs and continues)
    }
    this.schedule()
  }

  private schedule() {
    if (this.released) return
    this.timer = setTimeout(() => {
      void this.progress().finally(() => this.schedule())
    }, PROGRESS_INTERVAL_MS)
  }

  private async progress(positionMs?: number) {
    if (this.released) return
    const s = this.read()
    if (!s) return
    const pos = positionMs ?? this.probe.positionMs()
    if (!(pos > 0)) return
    try {
      await getSessionApi(this.api).reportPlaybackProgress({
        playbackProgressInfo: { ...this.common(s), PositionTicks: msToTicks(pos) },
      })
      this.lastReport = { kind: 'progress', positionMs: pos, at: Date.now() }
    } catch {
      // best effort
    }
  }

  /**
   * Stops the timer and sends Stopped (also when Start never went out, like upstream; the music player sends it
   * only for a session that started). Transcodes get their server encoder killed (`DELETE /Videos/ActiveEncodings`)
   * and live streams are closed. Safe to call twice.
   */
  release(opts: { failed?: boolean; closeLiveStream?: boolean; positionMs?: number; startedOnly?: boolean } = {}) {
    if (this.released) return
    this.released = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const s = this.read() ?? this.last
    if (!s) return
    const pos = opts.positionMs ?? this.probe.positionMs()
    const body = {
      ItemId: s.itemId,
      MediaSourceId: s.mediaSourceId,
      PositionTicks: pos >= 0 ? msToTicks(pos) : null,
      Failed: opts.failed ?? false,
      PlaySessionId: s.playSessionId,
      LiveStreamId: s.liveStreamId,
    }
    if (this.started || !opts.startedOnly) {
      this.lastReport = { kind: 'stopped', positionMs: pos, at: Date.now() }
      keepalive(this.api, 'POST', '/Sessions/Playing/Stopped', body)
    }
    if (s.playMethod !== 'DirectPlay' && s.playSessionId) stopTranscode(this.api, s.playSessionId)
    if (opts.closeLiveStream && s.liveStreamId) {
      keepalive(this.api, 'POST', `/LiveStreams/Close?${new URLSearchParams({ liveStreamId: s.liveStreamId })}`)
    }
  }
}

/** Ends the server's transcode of a play session (the web counterpart of releasing ExoPlayer's connection). */
export function stopTranscode(api: Api, playSessionId: string) {
  const q = new URLSearchParams({ deviceId: api.deviceInfo.id, playSessionId })
  keepalive(api, 'DELETE', `/Videos/ActiveEncodings?${q}`)
}

/** Fire-and-forget request that outlives the page (pagehide / tab close). */
export function keepalive(api: Api, method: 'POST' | 'DELETE', path: string, body?: unknown) {
  try {
    void fetch(`${api.basePath.replace(/\/+$/, '')}${path}`, {
      method,
      keepalive: true,
      headers: { Authorization: api.authorizationHeader, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => undefined)
  } catch {
    // fetch unavailable during teardown
  }
}
