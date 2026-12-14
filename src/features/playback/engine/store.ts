// The player's published state (Zustand): its shape is `PlaybackEngineState` (types.ts), its starting values, and keeping copies of edited items current.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { create } from 'zustand'
import { normalizeId } from '../../../lib/ids'
import { onItemPatched } from '../../../api/itemCache'
import { TrackIndex } from '../../../api/playback/streamChoice'
import type { PlaybackEngineState } from './types'

/** `AppPreference.DEFAULT_BITRATE`: 100 "Mbit" where 1 M = 1,048,576. */
export const DEFAULT_BITRATE = 100 * 1024 * 1024

export const initialPlaybackState: PlaybackEngineState = {
  status: 'idle',
  error: null,
  exit: null,
  autoplayBlocked: false,
  frameHeld: false,
  destination: null,
  queue: [],
  index: 0,
  hasNext: false,
  hasPrevious: false,
  item: null,
  entryKind: null,
  isLiveTv: false,
  source: null,
  playMethod: null,
  backend: null,
  streamUrl: null,
  playSessionId: null,
  liveStreamId: null,
  fallbackPath: [],
  allowDirectPlay: true,
  allowDirectStream: true,
  transcodeReasons: [],
  videoCopy: false,
  transcodeInfo: null,
  videoStreams: [],
  videoIndex: null,
  audioStreams: [],
  subtitleStreams: [],
  audioIndex: null,
  subtitleChoice: TrackIndex.UNSPECIFIED,
  subtitleIndex: null,
  audioReason: null,
  subtitleReason: null,
  subtitle: null,
  subtitleLoading: false,
  subtitleSample: false,
  positionMs: 0,
  durationMs: 0,
  bufferedMs: 0,
  paused: true,
  muted: false,
  volume: 1,
  playbackRate: 1,
  quality: null,
  videoWidth: 0,
  videoHeight: 0,
  chapters: [],
  trickplay: null,
  segment: null,
  segments: [],
  autoSkipped: null,
  nextUp: null,
  showControlsSignal: 0,
  stats: { droppedFrames: 0, totalFrames: 0, bandwidthEstimate: null, pipeline: null },
  lastReport: null,
}

export const usePlaybackStore = create<PlaybackEngineState>()(() => ({ ...initialPlaybackState }))

// The store keeps its own copies of items (the playing item, the queue entries, next up) that the query caches do
// not reach: a favourite or watched change made anywhere (the player's own favourite button, a web addition) is
// applied to them as well, so the state shown is right at once, after a rollback, and when the queue comes back
// to the entry and its reload fails.
onItemPatched((itemId, fn) => {
  const st = usePlaybackStore.getState()
  const same = (item: BaseItemDto | null | undefined): item is BaseItemDto => !!item?.Id && normalizeId(item.Id) === normalizeId(itemId)
  const patch: Partial<PlaybackEngineState> = {}
  if (same(st.item)) patch.item = fn(st.item)
  if (st.queue.some((e) => same(e.item))) patch.queue = st.queue.map((e) => (same(e.item) ? { ...e, item: fn(e.item) } : e))
  if (st.nextUp && same(st.nextUp.item)) patch.nextUp = { ...st.nextUp, item: fn(st.nextUp.item) }
  if (patch.item || patch.queue || patch.nextUp) usePlaybackStore.setState(patch)
})
