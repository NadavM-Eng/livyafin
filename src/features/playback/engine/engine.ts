// The playback engine: a headless port of W/ui/playback/PlaybackViewModel.kt for the browser. One instance owns
// one <video> element; the UI mounts it with `attachSurface` and drives everything through the commands below.
// State is published in `usePlaybackStore` (Zustand). See README.md for the contract and spec 05 for behaviour.
import type { Api } from '@jellyfin/sdk'
import type { BaseItemDto, DeviceProfile, MediaSourceInfo, MediaStream, PlayMethod } from '@jellyfin/sdk/lib/generated-client/models'
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api'
import { getMediaInfoApi } from '@jellyfin/sdk/lib/utils/api/media-info-api'
import { getMediaSegmentApi } from '@jellyfin/sdk/lib/utils/api/media-segment-api'
import { getSessionApi } from '@jellyfin/sdk/lib/utils/api/session-api'
import i18next from 'i18next'
import { itemImageUrl } from '../../../api/images'
import { getSession } from '../../../api/session'
import { toast } from '../../../app/toast'
import { getPrefs } from '../../../stores/preferences'
import {
  getItemPlayback,
  getSeriesTrackChoices,
  saveTrackSelection,
} from '../../../stores/playbackChoices'
import { createBackend, type PlayerBackend } from './backends'
import { browserDecodePlan } from './browserDecode'
import { detectCapabilities, type Capabilities } from '../../../api/playback/capabilities'
import { buildDeviceProfile, profileOptionsFromPrefs } from '../../../api/playback/deviceProfile'
import { initialLadder, isVideoCopy, onStreamFailure, restartFlags, transcodeReasons, type FallbackLadder, type FallbackStep } from './fallback'
import { endOfItemAction, nextUpCountdownStart, previousAction, shouldAutoPlayNextUp } from './nextUp'
import { buildPlaybackInfoDto, resolvePlaybackInfo } from './playbackInfo'
import { bindMediaSession, hasPrimaryArtwork, setMediaMetadata, updateMediaPosition } from '../../../api/playback/platform'
import { holdScreenOn } from '../../../lib/screenWakeLock'
import { createQueue, isSameMedia, PLAYABLE_KINDS, queueForPlayedItem, queuePosition, SUPPORTED_ITEM_KINDS, type QueueEntry } from './queue'
import { ProgressReporter } from '../../../api/playback/reporting'
import { evaluateSegments, SEGMENT_POLL_MS, segmentEndMs } from './segments'
import { endPositionMs, leaveReport, playerPositionMs, type Clock, type LeaveCause } from './leave'
import {
  chooseAudioStream,
  chooseSource,
  chooseSubtitleStream,
  resolveSubtitleIndex,
  TrackIndex,
  type ChoicePrefs,
  type ItemPlayback,
  type ServerUserConfig,
} from '../../../api/playback/streamChoice'
import { loadSubtitle } from './subtitles/loader'
import { createTrackSelections } from './trackSelection'
import { pickTrickplayInfo, trickplayImageAt, trickplaySheetCount, type TrickplayImage } from './trickplay'
import { trickplayTileUrl } from '../../../api/playback/urls'
import { itemTitle } from '../../common/itemText'
import { episodeLine } from '../ui/text'
import type { Chapter, ExitReason, PlaybackDestination, PlaybackEngineState, PlaybackError } from './types'
import { FrameWatchdog, type WatchdogReason } from './watchdog'
import { canCheckFile, checkFile, type FileState } from './fileCheck'
import { requestError, SERVER_ANSWER_TIMEOUT_MS } from './requestErrors'
import { firstVideoIndex, withVideoStream } from './videoTracks'
import { qualityRequest } from './quality'
import { DEFAULT_BITRATE, initialPlaybackState, usePlaybackStore } from './store'
import { ticksToMs } from '../../../lib/format'
import { normalizeId } from '../../../lib/ids'

/** A stream that has not produced `canplay` by then counts as failed to start. */
const START_TIMEOUT_DIRECT_MS = 20_000
const START_TIMEOUT_HLS_MS = 45_000

const set = (patch: Partial<PlaybackEngineState>) => usePlaybackStore.setState(patch)
const get = () => usePlaybackStore.getState()
const t = (key: string, opts: Record<string, unknown> = {}) => i18next.t(key, opts)

interface StreamRequest {
  item: BaseItemDto
  sourceId: string | null
  /** a video stream other than the file's first, played through a remux (videoTracks.ts); null for the first */
  videoIndex: number | null
  audioIndex: number | null
  subtitleIndex: number | null
  positionMs: number
  enableDirectPlay: boolean
  enableDirectStream: boolean
  maxBitrate: number
  /** the picture's height cap of a Quality choice below the film's own (quality.ts); null for none */
  maxHeight: number | null
}

interface SessionCtx {
  api: Api
  baseUrl: string
  token: string | null
  authorization: string | null
  userId: string
  userConfig: ServerUserConfig | null
  serverVersion: string | null
}

function sessionCtx(): SessionCtx | null {
  const s = getSession()
  if (!s) return null
  return {
    api: s.api,
    baseUrl: s.api.basePath,
    token: s.api.accessToken || null,
    authorization: s.api.accessToken ? s.api.authorizationHeader : null,
    userId: s.user.id,
    userConfig: (s.userDto.Configuration as ServerUserConfig | undefined) ?? null,
    serverVersion: s.server.version,
  }
}

/** The bitrate cap set in Settings (Max bitrate), the player's default (spec 05 §3). */
function settingsBitrate(): number {
  const p = getPrefs().maxBitrate
  return p > 0 ? p : DEFAULT_BITRATE
}

function choicePrefs(): ChoicePrefs {
  const p = getPrefs()
  return { preferredAudioLanguage: p.preferredAudioLang, preferredSubtitleLanguage: p.preferredSubtitleLang, subtitleMode: p.subtitleMode }
}

/** Subtitle list order of CurrentMediaInfo.getSubtitleStreams: the server profile's language first. */
function sortedSubtitleStreams(source: MediaSourceInfo | null, userConfig: ServerUserConfig | null): MediaStream[] {
  const subs = (source?.MediaStreams ?? []).filter((s) => s.Type === 'Subtitle')
  const pref = userConfig?.SubtitleLanguagePreference
  if (!pref?.trim()) return subs
  return [...subs].sort((a, b) => Number(b.Language != null && b.Language === pref) - Number(a.Language != null && a.Language === pref))
}

function chaptersOf(item: BaseItemDto): Chapter[] {
  return (item.Chapters ?? [])
    .map((c, index) => ({ index, startMs: ticksToMs(c.StartPositionTicks), name: c.Name ?? null, imageTag: c.ImageTag ?? null }))
    .sort((a, b) => a.startMs - b.startMs)
}

/**
 * The audio stream a progressive <video> plays when it cannot switch: the first one in the file. Edge, Chrome and
 * Firefox were measured on a file whose second track carries the default flag: all three play the first. This is
 * also what the server calls "not secondary" (the profile's IsSecondaryAudio condition).
 */
function defaultAudioIndex(source: MediaSourceInfo): number | null {
  return (source.MediaStreams ?? []).find((s) => s.Type === 'Audio')?.Index ?? null
}

export class PlaybackEngine {
  readonly video: HTMLVideoElement
  private caps: Capabilities | null = null
  private profileCache: { key: string; profile: DeviceProfile } | null = null
  private backend: PlayerBackend | null = null
  private reporter: ProgressReporter | null = null
  private watchdog: FrameWatchdog
  /** start() generation: a newer start abandons older async work */
  private session = 0
  /** stream generation: a newer PlaybackInfo/load abandons older work and events */
  private gen = 0
  /** generation of the stream currently loaded into the element */
  private loadedGen = -1
  private loadedUrl: string | null = null
  private failedGen = -1
  /** the last picture of the entry being left (holdFrame) */
  private heldFrame: HTMLCanvasElement | null = null
  private startTimer: ReturnType<typeof setTimeout> | null = null
  private ladder: FallbackLadder = initialLadder(false)
  private itemPlayback: ItemPlayback | null = null
  private burnedSubtitle: number | null = null
  private request: StreamRequest | null = null
  private segTimer: ReturnType<typeof setInterval> | null = null
  private segmentHandled = new Set<string>()
  private outroShown = new Set<string>()
  private nextUpTimer: ReturnType<typeof setInterval> | null = null
  private lastInteraction = Date.now()
  private subtitleAbort: AbortController | null = null
  /** what the loaded subtitle was loaded from: a restart that keeps it (another audio track, size or picture) keeps the cues and fonts */
  private subtitleKey: string | null = null
  /** the trickplay sheets of the entry being started: fetched once its first frame plays, not beside the first video bytes */
  private pendingTrickplay: (() => void) | null = null
  /** the item start() fetched in full: the first entry of its queue uses it instead of asking for it again */
  private fetchedItem: BaseItemDto | null = null
  private unbindMediaSession: (() => void) | null = null
  private started = false
  /** where the stream being loaded will start (leave.ts `Clock`) */
  private pendingStartMs: number | null = null
  /** a user seek made while the stream was still loading, applied once it settles */
  private pendingUserSeek = false

  constructor() {
    this.video = document.createElement('video')
    this.video.playsInline = true
    this.video.preload = 'auto'
    this.video.setAttribute('data-playback-video', '')
    Object.assign(this.video.style, { width: '100%', height: '100%', objectFit: 'contain', background: 'var(--fx-black)', display: 'block' })
    this.watchdog = new FrameWatchdog(this.video, (r) => this.onWatchdog(r))
    this.bindVideoEvents()
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.stop('user'))
    }
  }

  // -------------------------------------------------------------------------------------------
  // Surface

  /** Mounts the engine's <video> into `container` (pass null to detach). */
  attachSurface(container: HTMLElement | null) {
    if (container) {
      if (this.video.parentElement !== container) container.prepend(this.video)
    } else if (this.video.parentElement) {
      this.video.parentElement.removeChild(this.video)
    }
  }

  /** Video scale (PlaybackConstants playbackScaleOptions / spec B4 "Video scale"). */
  setContentScale(scale: 'FIT' | 'NONE' | 'CROP' | 'FILL' | 'Fill_WIDTH' | 'FILL_HEIGHT') {
    const s = this.video.style
    Object.assign(s, { position: '', inset: '', width: '100%', height: '100%', transform: '', left: '', top: '' })
    switch (scale) {
      case 'NONE':
        s.objectFit = 'none'
        break
      case 'CROP':
        s.objectFit = 'cover'
        break
      case 'FILL':
        s.objectFit = 'fill'
        break
      case 'Fill_WIDTH':
        Object.assign(s, { objectFit: 'contain', height: 'auto', position: 'absolute', left: '0', top: '50%', transform: 'translateY(-50%)' })
        break
      case 'FILL_HEIGHT':
        Object.assign(s, { objectFit: 'contain', width: 'auto', position: 'absolute', top: '0', left: '50%', transform: 'translateX(-50%)' })
        break
      default:
        s.objectFit = 'contain'
    }
  }

  // -------------------------------------------------------------------------------------------
  // Start / stop

  /** `init()` (PlaybackViewModel.kt:293-430): resolve the item, build the queue once, cinema intros, play. */
  async start(dest: PlaybackDestination): Promise<void> {
    this.stop(null)
    const session = ++this.session
    this.started = true
    const prefs = getPrefs()
    usePlaybackStore.setState({
      ...initialPlaybackState,
      status: 'loading',
      destination: dest,
      muted: this.video.muted,
      volume: this.video.volume,
      playbackRate: 1,
    })
    this.video.defaultPlaybackRate = 1
    this.video.playbackRate = 1
    const ctx = sessionCtx()
    if (!ctx) return this.fail({ kind: 'load-failed', detail: 'No session' })
    this.bindMediaSession()
    try {
      this.caps = await detectCapabilities()
      if (session !== this.session) return
      const positionMs = dest.kind === 'item' ? (dest.positionMs ?? 0) : 0
      const force = dest.kind === 'item' && !!dest.forceTranscode
      const item = (await getLibraryApi(ctx.api).getItem({ itemId: dest.itemId, userId: ctx.userId }, { timeout: SERVER_ANSWER_TIMEOUT_MS })).data
      if (session !== this.session) return
      this.fetchedItem = item

      let entries: QueueEntry[]
      if (item.Type && PLAYABLE_KINDS.has(item.Type)) {
        entries = [{ kind: 'media', item }]
        if (dest.kind === 'item') {
          // "this episode and the following ones" / "this movie and its parts" (step 10, built once)
          const q = await createQueue(ctx.api, item, { userId: ctx.userId }).catch(() => null)
          if (q?.ok && q.entries.length > 0) {
            entries = queueForPlayedItem(item, q.entries)
          }
        }
      } else {
        const q =
          dest.kind === 'list'
            ? await createQueue(ctx.api, item, {
                userId: ctx.userId,
                startIndex: dest.startIndex ?? 0,
                sort: dest.sort ?? undefined,
                shuffled: dest.shuffle,
                filter: dest.filter,
              })
            : await createQueue(ctx.api, item, { userId: ctx.userId, shuffled: dest.shuffle })
        if (session !== this.session) return
        if (!q.ok) return this.fail({ kind: 'load-failed', detail: q.message })
        if (q.entries.length === 0) {
          toast(t('web_playback_playlist_empty'))
          return this.requestExit('playlist-empty')
        }
        entries = q.entries
      }

      // Cinema mode: only when not resuming
      if (positionMs === 0 && prefs.cinemaMode && entries[0].item.Id) {
        try {
          const intros = (await getLibraryApi(ctx.api).getIntros({ itemId: entries[0].item.Id, userId: ctx.userId })).data.Items ?? []
          if (session !== this.session) return
          entries = [...intros.map((i) => ({ kind: 'intro' as const, item: i })), ...entries]
        } catch {
          // no intros
        }
      }
      set({ queue: entries })
      const played = await this.playEntry(0, positionMs, force, session)
      if (session !== this.session) return
      if (!played) await this.advance(1, session)
    } catch (err) {
      if (session === this.session) this.fail(requestError(err))
    }
  }

  /** Ends playback: Stopped report, encoder cleanup, element reset. `exit` also asks the UI to leave. */
  stop(exit: ExitReason | null) {
    this.session++
    this.gen++
    this.releaseFrame()
    this.teardownStream('stop')
    this.setPendingStart(null)
    this.clearItemTimers()
    this.subtitleAbort?.abort()
    this.pendingTrickplay = null
    this.fetchedItem = null
    this.unbindMediaSession?.()
    this.unbindMediaSession = null
    holdScreenOn('player', false)
    if (this.started) {
      this.started = false
      set({ status: exit ? 'ended' : 'idle', exit, nextUp: null, segment: null })
    }
  }

  // -------------------------------------------------------------------------------------------
  // Queue

  /** `play(playlistItem, positionMs)` (PlaybackViewModel.kt:446-625). Returns false when the entry was skipped. */
  private async playEntry(index: number, positionMs: number, force: boolean, session: number, leaving: LeaveCause = 'move'): Promise<boolean> {
    const entry = get().queue[index]
    if (!entry) return false
    this.gen++
    this.holdFrame()
    this.teardownStream(leaving)
    this.setPendingStart(positionMs)
    this.clearItemTimers()
    this.subtitleAbort?.abort()
    this.ladder = initialLadder(force)
    this.burnedSubtitle = null
    this.pendingTrickplay = null
    const q = get().queue
    set({
      index,
      ...queuePosition(index, q.length),
      entryKind: entry.kind,
      nextUp: null,
      segment: null,
      segments: [],
      subtitle: null,
      status: 'loading',
      error: null,
      fallbackPath: [],
      allowDirectPlay: this.ladder.allowDirectPlay,
      allowDirectStream: this.ladder.allowDirectStream,
      transcodeReasons: [],
      videoCopy: false,
      transcodeInfo: null,
    })
    const type = entry.item.Type ?? ''
    if (!SUPPORTED_ITEM_KINDS.has(type)) {
      toast(t('web_playback_unsupported_type', { p1: type }))
      return false
    }
    const ctx = sessionCtx()
    if (!ctx) return false
    // Queue entries come from list endpoints; fetch the full item (MediaSources, Chapters, Trickplay), unless start()
    // has just fetched this one
    const fetched = this.fetchedItem && entry.item.Id && normalizeId(this.fetchedItem.Id) === normalizeId(entry.item.Id) ? this.fetchedItem : null
    this.fetchedItem = null
    const item =
      fetched ??
      (entry.item.Id
        ? ((await getLibraryApi(ctx.api).getItem({ itemId: entry.item.Id, userId: ctx.userId }, { timeout: SERVER_ANSWER_TIMEOUT_MS }).then((r) => r.data).catch(() => null)) ??
          entry.item)
        : entry.item)
    if (session !== this.session) return true
    const isLive = item.Type === 'TvChannel'
    const stored = item.Id ? getItemPlayback(item.Id) : null
    const ip = stored?.sourceId ? stored : null
    this.itemPlayback = ip
    const source = isLive ? null : chooseSource(item.MediaSources, ip)
    if (!source && !isLive) {
      toast(t('web_playback_no_media_sources'))
      return false
    }
    const prefs = choicePrefs()
    const streams = source?.MediaStreams ?? []
    const audioCandidates = streams.filter((s) => s.Type === 'Audio')
    const subCandidates = streams.filter((s) => s.Type === 'Subtitle')
    const audio = source ? chooseAudioStream(audioCandidates, ip, getSeriesTrackChoices(item, 'AUDIO'), prefs, ctx.userConfig) : null
    const sub = source
      ? chooseSubtitleStream(audio?.stream?.Language, subCandidates, ip, getSeriesTrackChoices(item, 'SUBTITLE'), prefs, ctx.userConfig)
      : null
    const trickplay = pickTrickplayInfo(item.Trickplay, source?.Id)
    const itemId = item.Id
    const runTicks = source?.RunTimeTicks
    this.pendingTrickplay = trickplay && runTicks && itemId ? () => this.prefetchTrickplay(ctx, itemId, source?.Id ?? null, trickplay, ticksToMs(runTicks)) : null

    set({
      item,
      isLiveTv: isLive,
      // neither choice is remembered: every title starts on its first video stream, at Auto quality
      quality: null,
      videoStreams: streams.filter((s) => s.Type === 'Video'),
      videoIndex: null,
      audioStreams: audioCandidates,
      subtitleStreams: sortedSubtitleStreams(source, ctx.userConfig),
      audioIndex: audio?.stream?.Index ?? null,
      subtitleChoice: ip && ip.subtitleIndex < -1 ? ip.subtitleIndex : (sub?.stream?.Index ?? TrackIndex.DISABLED),
      subtitleIndex: sub?.stream?.Index ?? null,
      audioReason: audio?.reason ?? null,
      subtitleReason: sub?.reason ?? null,
      chapters: chaptersOf(item),
      trickplay,
      durationMs: ticksToMs(item.RunTimeTicks ?? source?.RunTimeTicks),
      positionMs: positionMs,
    })
    this.updateMediaMetadata(item)

    // skipBackOnResume is not applied at startup, only on un-pause (spec 05 §1.4)
    await this.changeStreams({
      item,
      sourceId: source?.Id ?? null,
      videoIndex: null,
      audioIndex: audio?.stream?.Index ?? null,
      subtitleIndex: sub?.stream?.Index ?? null,
      // a seek made while the item was loading wins over the resume point
      positionMs: this.positionMs(),
      enableDirectPlay: this.ladder.allowDirectPlay,
      enableDirectStream: this.ladder.allowDirectStream,
      maxBitrate: settingsBitrate(),
      maxHeight: null,
    })
    if (session !== this.session) return true
    if (item.Id) void this.listenForSegments(ctx, item.Id, session)
    return true
  }

  /** Moves through the queue in `direction` (+1/-1), skipping entries that cannot play. */
  private async advance(direction: 1 | -1, session = this.session): Promise<void> {
    let i = get().index + direction
    const q = get().queue
    while (i >= 0 && i < q.length) {
      const ok = await this.playEntry(i, 0, false, session)
      if (session !== this.session) return
      if (ok) return
      i += direction
    }
    if (direction === 1) this.requestExit('ended')
  }

  /** Next queue entry (`playNextUp`). */
  next() {
    this.cancelNextUp()
    if (get().hasNext) void this.advance(1)
  }

  /** Previous queue entry (media key Previous: always the previous entry, never a restart). */
  previous() {
    this.cancelNextUp()
    if (get().hasPrevious) void this.advance(-1)
  }

  /** On-screen Previous button rule: previous entry only within the first 3 s, else restart. */
  previousButton() {
    if (previousAction(this.positionMs(), get().hasPrevious) === 'previous-item') this.previous()
    else this.seekTo(0)
  }

  /** `playItemInPlaylist`. */
  playQueueIndex(index: number) {
    this.cancelNextUp()
    this.playIndex(index)
  }

  /** Plays entry `index`, or the first playable one after it, without waiting. */
  private playIndex(index: number, positionMs = 0, force = false, leaving: LeaveCause = 'move') {
    const session = this.session
    void (async () => {
      const ok = await this.playEntry(index, positionMs, force, session, leaving)
      if (!ok && session === this.session) await this.advance(1, session)
    })()
  }

  // -------------------------------------------------------------------------------------------
  // Streams

  /** `maxHeight`: a Quality choice's cap, applied as Settings' Max resolution is (the lower of the two wins). */
  private profile(ctx: SessionCtx, maxHeight: number | null = null): DeviceProfile {
    const caps = this.caps
    if (!caps) throw new Error('capabilities not detected')
    const opts = profileOptionsFromPrefs(getPrefs(), ctx.serverVersion)
    if (maxHeight) opts.maxResolution = opts.maxResolution > 0 ? Math.min(opts.maxResolution, maxHeight) : maxHeight
    const key = JSON.stringify({ ...opts, forceEnabledHdr: [...opts.forceEnabledHdr], forceDisabledHdr: [...opts.forceDisabledHdr] })
    if (this.profileCache?.key !== key) this.profileCache = { key, profile: buildDeviceProfile(caps, opts) }
    return this.profileCache.profile
  }

  /** Current device profile (debug page). */
  async deviceProfile(): Promise<DeviceProfile | null> {
    const ctx = sessionCtx()
    if (!ctx) return null
    this.caps ??= await detectCapabilities()
    return this.profile(ctx)
  }

  capabilities(): Capabilities | null {
    return this.caps
  }

  /** `changeStreams` full path: PlaybackInfo -> URL -> backend -> reporter -> subtitles (PlaybackViewModel.kt:631-900). */
  private async changeStreams(request: StreamRequest): Promise<void> {
    // the browser shows only a file's first picture: another one comes through the server's remux
    const req = request.videoIndex != null ? { ...request, enableDirectPlay: false } : request
    const gen = ++this.gen
    const session = this.session
    const ctx = sessionCtx()
    if (!ctx || !req.item.Id) return
    this.request = req
    this.teardownStream('restart')
    this.setPendingStart(req.positionMs)
    set({ status: 'loading', allowDirectPlay: req.enableDirectPlay, allowDirectStream: req.enableDirectStream })
    let res
    try {
      res = await getMediaInfoApi(ctx.api).getPostedPlaybackInfo({
        itemId: req.item.Id,
        playbackInfoDto: buildPlaybackInfoDto({
          deviceProfile: this.profile(ctx, req.maxHeight),
          audioIndex: req.audioIndex,
          subtitleIndex: req.subtitleIndex,
          mediaSourceId: req.sourceId,
          maxBitrate: req.maxBitrate,
          enableDirectPlay: req.enableDirectPlay,
          enableDirectStream: req.enableDirectStream,
          userId: ctx.userId,
        }),
      }, { timeout: SERVER_ANSWER_TIMEOUT_MS })
    } catch (err) {
      if (gen === this.gen) this.fail(requestError(err))
      return
    }
    if (gen !== this.gen || session !== this.session) return
    const resolved = resolvePlaybackInfo(res.data, req.item.Id, ctx.baseUrl, ctx.token)
    if (!resolved.ok) {
      const e: PlaybackError = resolved.error === 'server-error' ? { kind: 'server-error', code: resolved.code } : { kind: resolved.error }
      return this.fail(e)
    }
    const url = req.videoIndex != null && resolved.playMethod !== 'DirectPlay' ? withVideoStream(resolved.url, req.videoIndex) : resolved.url
    const caps = this.caps
    // a direct-played file the element cannot play as asked goes through the library (sound decoded here)
    const decode =
      resolved.playMethod === 'DirectPlay' && !resolved.hls
        ? browserDecodePlan(resolved.source, req.audioIndex, caps, getPrefs().webDecodeAudioInBrowser)
        : null
    let backend: PlayerBackend
    try {
      backend = await createBackend(
        this.video,
        resolved.hls,
        !!caps?.nativeHls,
        {
          onFatal: (e) => this.onFailure(gen, resolved.playMethod, e.reason ?? (e.type === 'network' ? 'network-error' : 'media-error'), e.detail),
          onStartError: () => this.checkFileEarly(gen),
        },
        decode,
      )
    } catch (err) {
      if (gen === this.gen) this.fail({ kind: 'unsupported-browser', detail: err instanceof Error ? err.message : String(err) })
      return
    }
    // another start or restart came while hls.js was loading
    if (gen !== this.gen || session !== this.session) return backend.destroy()
    this.backend = backend
    const audioIndex = req.audioIndex
    const subtitleStream = (resolved.source.MediaStreams ?? []).find((s) => s.Type === 'Subtitle' && s.Index === req.subtitleIndex) ?? null
    this.burnedSubtitle = subtitleStream?.DeliveryMethod === 'Encode' ? (subtitleStream.Index ?? null) : null
    const report = {
      itemId: req.item.Id,
      mediaSourceId: resolved.source.Id ?? null,
      playMethod: resolved.playMethod,
      playSessionId: resolved.playSessionId,
      liveStreamId: resolved.liveStreamId,
    }
    // the tracks follow in-place switches (setAudio / setSubtitle update the request); upstream kept the old ones
    this.reporter = new ProgressReporter(
      ctx.api,
      () => ({ ...report, audioStreamIndex: this.request?.audioIndex ?? null, subtitleStreamIndex: this.request?.subtitleIndex ?? null }),
      {
        positionMs: () => this.positionMs(),
        isPaused: () => this.video.paused,
        isMuted: () => this.video.muted,
        volume: () => this.video.volume,
      },
    )
    const reasons = resolved.playMethod === 'DirectPlay' ? [] : transcodeReasons(resolved.source.TranscodingUrl)
    // the PlaybackInfo source carries DeliveryMethod/DeliveryUrl for every subtitle stream
    if ((resolved.source.MediaStreams ?? []).length > 0) {
      set({
        videoStreams: (resolved.source.MediaStreams ?? []).filter((s) => s.Type === 'Video'),
        audioStreams: (resolved.source.MediaStreams ?? []).filter((s) => s.Type === 'Audio'),
        subtitleStreams: sortedSubtitleStreams(resolved.source, ctx.userConfig),
      })
    }
    set({
      source: resolved.source,
      playMethod: resolved.playMethod,
      transcodeReasons: reasons,
      videoCopy: resolved.playMethod === 'DirectStream' || (req.enableDirectStream && isVideoCopy(reasons)),
      backend: backend.kind,
      streamUrl: url,
      videoIndex: req.videoIndex,
      playSessionId: resolved.playSessionId,
      liveStreamId: resolved.liveStreamId,
      audioIndex,
      subtitleIndex: req.subtitleIndex,
      fallbackPath: this.ladder.path,
      autoplayBlocked: false,
    })
    this.loadedGen = gen
    this.loadedUrl = url
    this.failedGen = -1
    // a seek made during the PlaybackInfo round trip becomes the start position
    this.pendingUserSeek = false
    backend.load(url, this.positionMs() / 1000)
    this.video.playbackRate = get().playbackRate
    this.armStartTimer(gen, resolved.playMethod, resolved.hls)
    this.attemptPlay()
    if (resolved.playMethod === 'DirectPlay') this.video.addEventListener('loadedmetadata', () => this.activateDirectPlayTracks(gen), { once: true })
    if (resolved.playMethod === 'Transcode') void this.pollTranscodeInfo(ctx, gen)
    void this.loadSubtitleFor(subtitleStream, resolved.source, req.item.Id, gen)
  }

  /** TracksChangedListener: a direct-played file must play the chosen audio track or be remuxed. */
  private activateDirectPlayTracks(gen: number) {
    if (gen !== this.gen || !this.backend || !this.request) return
    const source = get().source
    const audioIndex = this.request.audioIndex
    if (!source || audioIndex == null || audioIndex < 0) return
    const audioCount = (source.MediaStreams ?? []).filter((s) => s.Type === 'Audio').length
    if (audioCount <= 1) return
    const tracks = this.backend.audioTracks()
    if (tracks.length > 0) {
      const sel = createTrackSelections(tracks, audioIndex, null, source)
      if (sel.audio === 'SELECTED' && sel.audioTrack) {
        this.backend.selectAudioTrack(sel.audioTrack.id)
        return
      }
    } else if (audioIndex === defaultAudioIndex(source)) {
      return
    }
    this.onFailure(gen, 'DirectPlay', 'track-activation', `audio index ${audioIndex} cannot be selected in place`)
  }

  private armStartTimer(gen: number, method: PlayMethod, hls: boolean) {
    if (this.startTimer) clearTimeout(this.startTimer)
    this.startTimer = setTimeout(() => {
      if (gen === this.gen && this.video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA && !this.video.paused) {
        this.onFailure(gen, method, 'start-timeout', 'no playable data')
      }
    }, hls ? START_TIMEOUT_HLS_MS : START_TIMEOUT_DIRECT_MS)
  }

  private attemptPlay() {
    const p = this.video.play()
    p?.catch((err: unknown) => {
      const name = (err as { name?: string } | null)?.name
      if (name === 'NotAllowedError') set({ autoplayBlocked: true, paused: true, status: 'paused' })
      // AbortError: a newer load replaced this one; NotSupportedError arrives through the 'error' event
    })
  }

  /** A stream failed (once per stream): fallback.ts decides what follows. */
  private onFailure(gen: number, method: PlayMethod, reason: string, detail?: string) {
    if (gen !== this.gen || this.failedGen === gen) return
    this.failedGen = gen
    this.actOnFailure(gen, { method, reason, detail }, null)
  }

  /** hls.js is still retrying the first segment: if the file is gone, say so now instead of after the retries. */
  private checkFileEarly(gen: number) {
    const file = this.fileToCheck()
    if (gen !== this.gen || this.failedGen === gen || !file) return
    void checkFile(...file).then((state) => {
      if (gen !== this.gen || this.failedGen === gen || state !== 'missing') return
      this.failedGen = gen
      this.actOnFailure(gen, { method: get().playMethod ?? 'Transcode', reason: 'start-error' }, state)
    })
  }

  /** The current stream's file, when it can be read directly (fileCheck.ts). */
  private fileToCheck(): Parameters<typeof checkFile> | null {
    const ctx = sessionCtx()
    const source = get().source
    const itemId = this.request?.item.Id
    return ctx && itemId && canCheckFile(source) ? [ctx.baseUrl, ctx.token, itemId, source] : null
  }

  /** Carries out `onStreamFailure`: check the file, refuse the chosen picture, the error screen, or one rung down. */
  private actOnFailure(gen: number, failure: FallbackStep, fileState: FileState | null) {
    const req = this.request
    const file = this.fileToCheck()
    const action = onStreamFailure({ ladder: this.ladder, failure, fileState, canCheckFile: !!file, request: req, positionMs: this.positionMs() })
    switch (action.kind) {
      case 'check-file':
        if (file) void checkFile(...file).then((state) => gen === this.gen && this.actOnFailure(gen, failure, state))
        return
      case 'refuse-video':
        return this.refuseVideoTrack()
      case 'final':
        return this.failFinal(action.step, action.error)
      case 'restart':
        this.ladder = action.ladder
        if (req) void this.changeStreams({ ...req, positionMs: action.positionMs, ...flagsOf(action.ladder) })
    }
  }

  /** The error screen for the current stream, with the stream detached and its session reported stopped. */
  private failFinal(step: FallbackStep, error: PlaybackError) {
    this.ladder = { ...this.ladder, path: [...this.ladder.path, step] }
    set({ fallbackPath: this.ladder.path })
    // Detach the player first: a live hls.js instance keeps requesting segments for the killed PlaySessionId,
    // which makes the server start the encoder again.
    const leave = leaveReport({ cause: 'failed', clock: this.clock() })
    this.fail(error)
    this.backend?.destroy()
    this.backend = null
    this.reporter?.release(leave)
    this.setPendingStart(leave.positionMs)
    set({ positionMs: leave.positionMs })
  }

  /** DEV/testing: treat the current stream as failed and take one step down the ladder. */
  debugFail(reason = 'manual') {
    const m = get().playMethod
    if (m) this.onFailure(this.gen, m, reason)
  }

  /**
   * Error screen "Retry" / "Play with transcoding": replays the current entry from where it stopped, from a fresh
   * ladder (or straight from full transcode). Falls back to a fresh start when no entry was loaded yet.
   */
  retry(forceTranscode = false) {
    const st = get()
    const resumeAt = Math.max(st.positionMs, this.request?.positionMs ?? 0)
    if (st.queue.length === 0 || !st.queue[st.index]) {
      const dest = st.destination
      if (!dest) return
      void this.start(dest.kind === 'item' ? { ...dest, forceTranscode: forceTranscode || dest.forceTranscode } : dest)
      return
    }
    this.started = true
    set({ error: null, status: 'loading' })
    this.playIndex(st.index, resumeAt, forceTranscode)
  }

  /**
   * After a subtitle download (SubtitleSearchUtils.downloadAndSwitchSubtitles): adopt the refreshed item, save the
   * new subtitle (and the shifted audio index when the user had picked one) and restart at the current position.
   */
  async reloadWithSubtitle(item: BaseItemDto, subtitleIndex: number, audioIndex: number | null) {
    if (!this.request) return
    const ctx = sessionCtx()
    if (audioIndex != null && audioIndex !== this.request.audioIndex && this.itemPlayback && this.itemPlayback.audioIndex !== TrackIndex.UNSPECIFIED) {
      this.itemPlayback = saveTrackSelection(item, this.itemPlayback, audioIndex, 'Audio')
    }
    this.itemPlayback = saveTrackSelection(item, this.itemPlayback, subtitleIndex, 'Subtitle')
    const source = chooseSource(item.MediaSources, this.itemPlayback)
    set({
      item,
      audioStreams: (source?.MediaStreams ?? []).filter((s) => s.Type === 'Audio'),
      subtitleStreams: sortedSubtitleStreams(source, ctx?.userConfig ?? null),
      subtitleChoice: subtitleIndex,
      subtitleReason: { kind: 'Item', itemPlayback: this.itemPlayback },
    })
    await this.changeStreams({
      ...this.request,
      item,
      audioIndex,
      subtitleIndex,
      positionMs: this.positionMs(),
      ...flagsOf(restartFlags(this.ladder)),
    })
  }

  private onWatchdog(reason: WatchdogReason) {
    const m = get().playMethod
    if (m) this.onFailure(this.gen, m, reason)
  }

  private teardownStream(cause: LeaveCause) {
    if (this.startTimer) clearTimeout(this.startTimer)
    this.startTimer = null
    this.watchdog.stop()
    // detach the player before the server encoder is killed, so no segment request races the cleanup; the
    // position is read first because detaching resets currentTime
    const leave = leaveReport({ cause, clock: this.clock() })
    // the stream is dead from here: element events fired by the detach itself (WebKit sends 'pause') must not
    // be reported as progress of a session that is being stopped
    this.loadedGen = -1
    if (this.backend) {
      this.backend.destroy()
      this.backend = null
    }
    this.reporter?.release(leave)
    if (this.reporter) set({ lastReport: this.reporter.lastReport })
    this.reporter = null
    this.loadedUrl = null
  }

  /**
   * Web: moving to another queue entry keeps the picture of the one being left on screen, drawn into a canvas over
   * the element, until the next entry has a frame (as Jellyfin's web client, whose element keeps its last frame
   * while the next source loads). Detaching the stream empties the element, which showed black. Only when a
   * picture is there: at the first start the element is empty and the player's black cover shows instead.
   */
  private holdFrame() {
    const v = this.video
    // no picture in the element (a second move before the first one has a frame, a skipped entry): the picture
    // already held stays, a black cover would flash otherwise
    if (!v.parentElement || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return
    this.releaseFrame()
    // drawn at most at the size it is shown (a 4K frame would take 33 MB for a moment)
    const fit = Math.min(1, Math.max((v.clientWidth * devicePixelRatio) / v.videoWidth, (v.clientHeight * devicePixelRatio) / v.videoHeight) || 1)
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(v.videoWidth * fit))
    c.height = Math.max(1, Math.round(v.videoHeight * fit))
    try {
      c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
    } catch {
      return
    }
    // the same box and scale as the video (setContentScale writes them inline)
    c.style.cssText = v.style.cssText
    c.style.display = 'block'
    if (!c.style.position) Object.assign(c.style, { position: 'absolute', inset: '0' })
    c.setAttribute('aria-hidden', 'true')
    c.dataset.playerHeldFrame = ''
    v.after(c)
    this.heldFrame = c
    set({ frameHeld: true })
  }

  private releaseFrame() {
    if (!this.heldFrame) return
    this.heldFrame.remove()
    this.heldFrame = null
    set({ frameHeld: false })
  }

  private fail(error: PlaybackError) {
    this.watchdog.stop()
    if (this.startTimer) clearTimeout(this.startTimer)
    // stop listening to the dead stream's element events so they cannot overwrite the error state
    this.loadedGen = -1
    this.video.pause()
    this.releaseFrame()
    set({ status: 'error', error, paused: true })
    holdScreenOn('player', false)
  }

  private requestExit(reason: ExitReason) {
    this.stop(reason)
  }

  private async pollTranscodeInfo(ctx: SessionCtx, gen: number) {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    while (gen === this.gen) {
      await sleep(2000)
      if (gen !== this.gen) return
      try {
        const sessions = (await getSessionApi(ctx.api).getSessions({ deviceId: ctx.api.deviceInfo.id })).data
        const info = sessions[0]?.TranscodingInfo
        if (info) {
          if (gen !== this.gen) return
          set({ transcodeInfo: info })
          // the server re-encodes a chosen picture after all (a limit the track check does not know): stop it
          if (this.request?.videoIndex != null && info.IsVideoDirect === false) this.refuseVideoTrack()
          return
        }
      } catch {
        return
      }
      await sleep(3000)
    }
  }

  /** The debug overlay's numbers, sampled now and every second while it is open; returns the stop function. */
  watchStats(): () => void {
    const sample = () => {
      const q = this.video.getVideoPlaybackQuality?.()
      set({
        stats: {
          droppedFrames: q?.droppedVideoFrames ?? 0,
          totalFrames: q?.totalVideoFrames ?? 0,
          bandwidthEstimate: this.backend?.bandwidthEstimate() ?? null,
          pipeline: this.backend?.pipeline?.() ?? null,
        },
        lastReport: this.reporter?.lastReport ?? get().lastReport,
      })
    }
    sample()
    const id = setInterval(sample, 1000)
    return () => clearInterval(id)
  }

  // -------------------------------------------------------------------------------------------
  // Tracks

  /** `changeAudioStream`: save the choice, then switch in place when the backend can, else restart. */
  setAudio(index: number) {
    const st = get()
    const item = st.item
    const source = st.source
    if (!item || !source || !this.request || index === st.audioIndex) return
    this.itemPlayback = saveTrackSelection(item, this.itemPlayback, index, 'Audio')
    let subtitleIndex = this.request.subtitleIndex
    if (st.subtitleChoice === TrackIndex.ONLY_FORCED) {
      subtitleIndex = resolveSubtitleIndex(source, index, TrackIndex.ONLY_FORCED, choicePrefs(), sessionCtx()?.userConfig)
    }
    set({ audioReason: { kind: 'Item', itemPlayback: this.itemPlayback } })
    const fast = st.playMethod === 'DirectPlay' && subtitleIndex === this.request.subtitleIndex && this.trySwitchAudioInPlace(index, source)
    if (fast) {
      this.request = { ...this.request, audioIndex: index }
      set({ audioIndex: index })
      this.reporter?.report()
      return
    }
    // A progressive <video> without the audioTracks API plays only the file's first audio track (spec B4 "ExoPlayer
    // in-player audio switch in direct play"). The device profile says so (IsSecondaryAudio), so the server answers
    // a request for any other track with a remux and for the first one with direct play again: no ladder step.
    this.restartWith({ audioIndex: index, subtitleIndex })
  }

  private trySwitchAudioInPlace(index: number, source: MediaSourceInfo): boolean {
    const tracks = this.backend?.audioTracks() ?? []
    if (tracks.length === 0) return false
    const sel = createTrackSelections(tracks, index, null, source)
    return sel.audio === 'SELECTED' && !!sel.audioTrack && !!this.backend?.selectAudioTrack(sel.audioTrack.id)
  }

  /**
   * `changeSubtitleStream`: index is a stream index or TrackIndex.DISABLED / ONLY_FORCED. External text/ASS swaps
   * in the renderer without touching the stream; burn-in formats (or leaving one) restart the stream.
   */
  setSubtitle(index: number) {
    const st = get()
    const item = st.item
    const source = st.source
    if (!item || !source || !this.request) return
    this.itemPlayback = saveTrackSelection(item, this.itemPlayback, index, 'Subtitle')
    const ctx = sessionCtx()
    const resolved = resolveSubtitleIndex(source, st.audioIndex, index, choicePrefs(), ctx?.userConfig)
    const target = resolved != null && resolved >= 0 ? ((source.MediaStreams ?? []).find((s) => s.Type === 'Subtitle' && s.Index === resolved) ?? null) : null
    set({ subtitleChoice: index, subtitleReason: { kind: 'Item', itemPlayback: this.itemPlayback } })
    const concrete = target?.Index ?? null
    const inPlace = this.burnedSubtitle == null && (target == null || target.DeliveryMethod === 'External')
    if (inPlace) {
      this.request = { ...this.request, subtitleIndex: concrete }
      set({ subtitleIndex: concrete })
      this.reporter?.report()
      void this.loadSubtitleFor(target, source, item.Id ?? '', this.gen)
      return
    }
    this.restartWith({ subtitleIndex: concrete })
  }

  /**
   * Web addition (Jellyfin 12): plays another video stream of the title. Any but the first goes through a remux with
   * the picture copied (the stream address names it), since no browser here switches a file's pictures itself.
   */
  setVideo(index: number) {
    const st = get()
    if (!this.request || !st.source) return
    const videoIndex = index === firstVideoIndex(st.source) ? null : index
    // after the fallback has turned stream copy off, another picture could only be re-encoded
    if (videoIndex === this.request.videoIndex || (videoIndex != null && !this.ladder.allowDirectStream)) return
    this.restartWith({ videoIndex })
  }

  /** The same title again from where it is, on the fallback rung it is on, with `patch` applied (a track or size change). */
  private restartWith(patch: Partial<StreamRequest>) {
    if (this.request) void this.changeStreams({ ...this.request, ...patch, positionMs: this.positionMs(), ...flagsOf(restartFlags(this.ladder)) })
  }

  /** The chosen picture would be re-encoded by the server: say so and go back to the first one. */
  private refuseVideoTrack() {
    if (!this.request) return
    toast(t('web_video_track_refused'))
    this.restartWith({ videoIndex: null })
  }

  /**
   * The Quality choice (owner decision d13, replacing the player's Max bitrate list): a size from QUALITY_STEPS, or
   * null for Auto. A size below the film's own makes the server convert the picture; this film only.
   */
  setQuality(height: number | null) {
    const st = get()
    if (!this.request || height === st.quality) return
    const video = st.videoStreams.find((s) => s.Index === (st.videoIndex ?? firstVideoIndex(st.source))) ?? null
    const ask = qualityRequest(height, video, settingsBitrate())
    set({ quality: height })
    // the film's own size after Auto (or the reverse) asks for the same stream: nothing restarts
    if (ask.maxHeight === this.request.maxHeight && ask.maxBitrate === this.request.maxBitrate) return
    this.restartWith(ask)
  }

  private async loadSubtitleFor(stream: MediaStream | null, source: MediaSourceInfo, itemId: string, gen: number) {
    const key = stream ? [itemId, source.Id, stream.Index, stream.DeliveryMethod, stream.DeliveryUrl, getPrefs().assSubtitleMode].join('|') : null
    const st = get()
    // a restart with the same subtitle: what is loaded is the same file, and it stays on screen meanwhile
    if (key && key === this.subtitleKey && st.subtitle && st.subtitle.kind !== 'unavailable' && !st.subtitleLoading) return
    this.subtitleKey = null
    this.subtitleAbort?.abort()
    if (!stream) {
      set({ subtitle: null, subtitleLoading: false })
      return
    }
    const ctx = sessionCtx()
    if (!ctx) return
    const abort = new AbortController()
    this.subtitleAbort = abort
    set({ subtitleLoading: true, subtitle: null })
    try {
      const data = await loadSubtitle(stream, {
        baseUrl: ctx.baseUrl,
        authorization: ctx.authorization,
        itemId,
        source,
        assMode: getPrefs().assSubtitleMode,
        signal: abort.signal,
      })
      if (abort.signal.aborted || gen !== this.gen) return
      this.subtitleKey = key
      set({ subtitle: data, subtitleLoading: false })
    } catch {
      if (!abort.signal.aborted) set({ subtitle: { kind: 'unavailable', streamIndex: stream.Index ?? -1 }, subtitleLoading: false })
    }
  }

  // -------------------------------------------------------------------------------------------
  // Transport

  positionMs(): number {
    return playerPositionMs(this.clock())
  }

  private endMs(): number {
    return endPositionMs(this.clock())
  }

  private clock(): Clock {
    return { pendingStartMs: this.pendingStartMs, currentTimeS: this.video.currentTime, durationS: this.video.duration, itemDurationMs: get().durationMs }
  }

  private setPendingStart(ms: number | null) {
    this.pendingStartMs = ms == null ? null : Math.max(0, ms)
    this.pendingUserSeek = false
  }

  /** The loading stream reached playable data: the element's position is real from now on. */
  private settlePendingStart() {
    if (this.pendingStartMs == null) return
    const target = this.pendingStartMs
    const userSeek = this.pendingUserSeek
    this.setPendingStart(null)
    if (userSeek && Math.abs(this.video.currentTime * 1000 - target) > 1000) this.video.currentTime = target / 1000
  }

  /** Play; when un-pausing, rewinds by skipBackOnResume (on-screen Play, one-click pause, media session). */
  play() {
    this.reportInteraction()
    const skip = getPrefs().skipBackOnResume
    if (this.video.paused && skip > 0 && this.video.currentTime > 0) {
      this.video.currentTime = Math.max(0, this.video.currentTime - skip / 1000)
    }
    set({ autoplayBlocked: false })
    this.attemptPlay()
  }

  pause() {
    this.reportInteraction()
    this.video.pause()
  }

  togglePlay() {
    if (this.video.paused) this.play()
    else this.pause()
  }

  seekTo(ms: number) {
    const dur = get().durationMs
    const target = Math.max(0, dur > 0 ? Math.min(ms, dur) : ms)
    if (this.pendingStartMs != null) {
      // still loading: the backend would override a seek on the empty element with its start position
      this.pendingStartMs = target
      this.pendingUserSeek = true
    } else {
      this.video.currentTime = target / 1000
    }
    set({ positionMs: target })
  }

  seekBy(deltaMs: number) {
    this.seekTo(this.positionMs() + deltaMs)
  }

  skipBack() {
    this.seekBy(-getPrefs().skipBack)
  }

  skipForward() {
    this.seekBy(getPrefs().skipForward)
  }

  setPlaybackRate(rate: number) {
    // the media load algorithm resets playbackRate to defaultPlaybackRate on every new stream (track/bitrate
    // restarts, next item); the speed is kept for the whole page like upstream's remembered playbackSpeed
    this.video.defaultPlaybackRate = rate
    this.video.playbackRate = rate
    set({ playbackRate: rate })
  }

  setVolume(v: number) {
    this.video.volume = Math.min(1, Math.max(0, v))
  }

  setMuted(m: boolean) {
    this.video.muted = m
  }

  /** Any user interaction (keys, pointer, touch); feeds pass-out protection. */
  reportInteraction() {
    this.lastInteraction = Date.now()
  }

  // -------------------------------------------------------------------------------------------
  // Segments

  private async listenForSegments(ctx: SessionCtx, itemId: string, session: number) {
    let segments
    try {
      segments = (await getMediaSegmentApi(ctx.api).getItemSegments({ itemId })).data.Items ?? []
    } catch {
      return
    }
    if (session !== this.session || normalizeId(get().item?.Id) !== normalizeId(itemId) || segments.length === 0) return
    set({ segments })
    if (this.segTimer) clearInterval(this.segTimer)
    this.segTimer = setInterval(() => {
      const st = get()
      const next = st.queue[st.index + 1]
      const r = evaluateSegments({
        segments,
        positionMs: this.positionMs(),
        itemId,
        prefs: getPrefs(),
        hasNext: st.hasNext,
        nextIsMedia: next?.kind === 'media',
        handled: this.segmentHandled,
        outroShown: this.outroShown,
      })
      if (r.markOutroShown) this.outroShown.add(r.markOutroShown)
      if (r.showNextUp) this.showNextUp(st.index + 1)
      if (r.markHandled) this.segmentHandled.add(r.markHandled)
      if (r.seekToMs != null) {
        this.seekTo(r.seekToMs)
        const seg = r.state && r.state !== 'keep' ? r.state.segment : null
        if (seg) set({ autoSkipped: { segmentId: seg.Id ?? '', type: seg.Type ?? 'Unknown', at: Date.now() } })
      }
      if (r.state !== 'keep' && (r.state?.segment.Id !== st.segment?.segment.Id || r.state?.interacted !== st.segment?.interacted)) {
        set({ segment: r.state })
      }
    }, SEGMENT_POLL_MS)
  }

  /** Floating Skip button clicked (`updateSegment(id, dismissed = false)`): seek past the end + 1 ms. */
  skipSegment() {
    const seg = get().segment?.segment
    if (!seg?.Id) return
    this.segmentHandled.add(seg.Id)
    set({ segment: null })
    this.seekTo(segmentEndMs(seg) + 1)
  }

  /** Skip button dismissed by Back or its 10 s timeout (`updateSegment(id, dismissed = true)`). */
  dismissSegment() {
    const s = get().segment
    if (!s?.segment.Id) return
    this.segmentHandled.add(s.segment.Id)
    set({ segment: { ...s, interacted: true } })
  }

  // -------------------------------------------------------------------------------------------
  // Next up

  private showNextUp(start: number) {
    const { queue, item: playing } = get()
    // never offer the item that is playing (a second copy of it in the queue)
    let index = start
    while (index < queue.length && isSameMedia(queue[index].item, playing)) index++
    const entry = queue[index]
    if (!entry || entry.kind !== 'media') return
    const autoplay = shouldAutoPlayNextUp(getPrefs(), this.lastInteraction, Date.now())
    const countdown = nextUpCountdownStart(getPrefs(), autoplay)
    set({ nextUp: { index, item: entry.item, countdown } })
    if (this.nextUpTimer) clearInterval(this.nextUpTimer)
    this.nextUpTimer = null
    if (countdown == null) return
    if (countdown <= 0) {
      this.playNextUp()
      return
    }
    this.nextUpTimer = setInterval(() => {
      const nu = get().nextUp
      if (!nu || nu.countdown == null) return this.clearNextUpTimer()
      const left = nu.countdown - 1
      if (left <= 0) {
        this.clearNextUpTimer()
        this.playNextUp()
      } else set({ nextUp: { ...nu, countdown: left } })
    }, 1000)
  }

  private clearNextUpTimer() {
    if (this.nextUpTimer) clearInterval(this.nextUpTimer)
    this.nextUpTimer = null
  }

  /** Play the Next Up entry now (card click or countdown end). */
  playNextUp() {
    const nu = get().nextUp
    this.reportInteraction()
    this.clearNextUpTimer()
    set({ nextUp: null })
    if (nu) this.playIndex(nu.index, 0, false, 'next-up')
    else this.next()
  }

  /** Back while counting down: stop autoplay, keep the panel. */
  cancelNextUpCountdown() {
    this.clearNextUpTimer()
    const nu = get().nextUp
    if (nu) set({ nextUp: { ...nu, countdown: null } })
  }

  /** Hide the panel (`cancelUpNextEpisode`). */
  cancelNextUp() {
    this.clearNextUpTimer()
    if (get().nextUp) set({ nextUp: null })
  }

  /**
   * The Back chain while controls are hidden (PlaybackPage BackHandlers): Skip button -> Next Up countdown ->
   * Next Up panel (or leave when the item has finished). Returns true when consumed; false = leave the player.
   */
  handleBack(): boolean {
    const st = get()
    if (st.segment && !st.segment.interacted && !st.nextUp) {
      this.dismissSegment()
      return true
    }
    if (st.nextUp) {
      if (st.nextUp.countdown != null && st.nextUp.countdown > 0) {
        this.cancelNextUpCountdown()
        return true
      }
      if (!this.video.paused && !this.video.ended) {
        this.cancelNextUp()
        return true
      }
      return false
    }
    return false
  }

  private onEnded() {
    const st = get()
    this.reporter?.onEnded(this.endMs())
    const next = st.queue[st.index + 1] ?? null
    const prefs = getPrefs()
    const action = endOfItemAction(next?.kind ?? null, st.entryKind ?? 'media', prefs, shouldAutoPlayNextUp(prefs, this.lastInteraction, Date.now()))
    switch (action) {
      case 'play-next':
        void this.advance(1)
        break
      case 'show-next-up':
        if (!st.nextUp) this.showNextUp(st.index + 1)
        break
      case 'show-controls':
        set({ status: 'ended', showControlsSignal: st.showControlsSignal + 1 })
        break
      case 'exit':
        this.requestExit('ended')
        break
    }
  }

  // -------------------------------------------------------------------------------------------
  // Trickplay

  /** Image URL and sprite rectangle for a position, or null without trickplay. */
  trickplayImage(positionMs: number): TrickplayImage | null {
    const st = get()
    const ctx = sessionCtx()
    if (!st.trickplay || !st.item?.Id || !ctx) return null
    return trickplayImageAt(ctx.baseUrl, ctx.token, st.item.Id, st.source?.Id ?? null, st.trickplay, positionMs)
  }

  private prefetchTrickplay(ctx: SessionCtx, itemId: string, sourceId: string | null, info: NonNullable<PlaybackEngineState['trickplay']>, durationMs: number) {
    const n = Math.min(trickplaySheetCount(info, durationMs), 200)
    for (let i = 0; i < n; i++) {
      const img = new Image()
      img.decoding = 'async'
      img.src = trickplayTileUrl(ctx.baseUrl, itemId, info.Width ?? 0, i, sourceId, ctx.token)
    }
  }

  // -------------------------------------------------------------------------------------------
  // Element events, media session

  private clearItemTimers() {
    if (this.segTimer) clearInterval(this.segTimer)
    this.segTimer = null
    this.segmentHandled.clear()
    this.outroShown.clear()
    this.clearNextUpTimer()
  }

  private bindVideoEvents() {
    const v = this.video
    const isCurrent = () => this.loadedGen === this.gen && this.loadedGen >= 0
    v.addEventListener('playing', () => {
      if (!isCurrent()) return
      if (this.startTimer) clearTimeout(this.startTimer)
      this.settlePendingStart()
      this.releaseFrame()
      set({ status: 'playing', paused: false, autoplayBlocked: false })
      this.pendingTrickplay?.()
      this.pendingTrickplay = null
      this.reporter?.onPlayingChanged(true)
      if (this.request?.item.MediaType !== 'Audio' && (get().source?.MediaStreams ?? []).some((s) => s.Type === 'Video')) this.watchdog.start()
      holdScreenOn('player', true)
      updateMediaPosition(this.positionMs(), get().durationMs, v.playbackRate, false, true)
    })
    v.addEventListener('pause', () => {
      if (!isCurrent()) return
      set({ status: v.ended ? 'ended' : 'paused', paused: true })
      this.reporter?.onPlayingChanged(false)
      holdScreenOn('player', false)
      updateMediaPosition(this.positionMs(), get().durationMs, v.playbackRate, true, true)
    })
    v.addEventListener('waiting', () => {
      if (isCurrent() && !v.paused) set({ status: 'buffering' })
    })
    v.addEventListener('canplay', () => {
      if (!isCurrent()) return
      if (this.startTimer) clearTimeout(this.startTimer)
      this.settlePendingStart()
      this.releaseFrame()
      if (get().status === 'loading' || get().status === 'buffering') set({ status: v.paused ? 'paused' : 'playing' })
    })
    v.addEventListener('timeupdate', () => {
      if (!isCurrent()) return
      const b = v.buffered
      let buffered = 0
      for (let i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime + 0.5) buffered = Math.max(buffered, b.end(i))
      const dur = this.endMs()
      set({ positionMs: this.positionMs(), bufferedMs: buffered * 1000, durationMs: dur })
      updateMediaPosition(this.positionMs(), dur, v.playbackRate, v.paused)
    })
    v.addEventListener('loadedmetadata', () => {
      if (!isCurrent()) return
      v.playbackRate = get().playbackRate
      set({ videoWidth: v.videoWidth, videoHeight: v.videoHeight })
    })
    v.addEventListener('resize', () => set({ videoWidth: v.videoWidth, videoHeight: v.videoHeight }))
    v.addEventListener('seeked', () => {
      if (isCurrent()) this.reporter?.report()
    })
    v.addEventListener('volumechange', () => set({ volume: v.volume, muted: v.muted }))
    v.addEventListener('ratechange', () => set({ playbackRate: v.playbackRate }))
    v.addEventListener('ended', () => {
      if (isCurrent()) this.onEnded()
    })
    v.addEventListener('error', () => {
      // hls.js and the library own their media source and report their own errors
      if (!isCurrent() || !this.backend || this.backend.kind === 'hlsjs' || this.backend.kind === 'eac3') return
      // ignore errors from the src being cleared during teardown
      if (!v.getAttribute('src') || v.src !== new URL(this.loadedUrl ?? '', location.href).href) return
      const m = get().playMethod
      if (m) this.onFailure(this.gen, m, 'media-error', v.error ? `MediaError ${v.error.code}${v.error.message ? `: ${v.error.message}` : ''}` : undefined)
    })
  }

  private bindMediaSession() {
    this.unbindMediaSession?.()
    this.unbindMediaSession = bindMediaSession({
      play: () => this.play(),
      pause: () => this.pause(),
      seekBackward: () => this.skipBack(),
      seekForward: () => this.skipForward(),
      seekTo: (ms) => this.seekTo(ms),
      previous: () => this.previous(),
      next: () => this.next(),
      stop: () => this.stop('user'),
    })
  }

  private updateMediaMetadata(item: BaseItemDto) {
    setMediaMetadata({
      title: itemTitle(item) ?? '',
      subtitle: item.Type === 'Episode' ? episodeLine(t, item) : item.ProductionYear != null ? String(item.ProductionYear) : '',
      artworkUrl: hasPrimaryArtwork(item) ? itemImageUrl(item, 'Primary', { width: 512 }) : null,
    })
  }
}

function flagsOf(f: { allowDirectPlay?: boolean; allowDirectStream?: boolean; enableDirectPlay?: boolean; enableDirectStream?: boolean }) {
  return {
    enableDirectPlay: f.enableDirectPlay ?? f.allowDirectPlay ?? true,
    enableDirectStream: f.enableDirectStream ?? f.allowDirectStream ?? true,
  }
}

let instance: PlaybackEngine | null = null

/** The page-wide engine (created on first use, so importing this module has no side effects). */
export function getPlaybackEngine(): PlaybackEngine {
  if (!instance) {
    instance = new PlaybackEngine()
    // test hook for the Playwright verification scripts
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__playback = { engine: instance, store: usePlaybackStore }
  }
  return instance
}
