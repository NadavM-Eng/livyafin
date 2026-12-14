// Pure mappings behind the Overview: where an attention item leads, its tone, activity rows and counts, short ages, clock text and the transcode reasons.
import type { ActivityLogEntry } from '@jellyfin/sdk/lib/generated-client/models'
import { nav } from '../../../app/nav'
import type { AttentionItem, AttentionKind } from '../api/useAttention'
import { FAILED_SIGNIN_WINDOW_MS } from '../api/queries'
import { ticksToMs } from '../../../lib/format'
import type { NowPlayingRow } from '../api/nowPlaying'
import type { SessionActionsProps } from './SessionActions'

/** The route an attention item opens. */
export function attentionHref(item: AttentionItem): string {
  const { area, id } = item.target
  switch (area) {
    case 'server':
      return nav.admin.server()
    case 'tasks':
      return id ? nav.admin.task(id) : nav.admin.tasks()
    case 'plugins':
      return id ? nav.admin.plugin(id) : nav.admin.plugins()
  }
}

export type AttentionTone = 'err' | 'warn' | 'note'

/** How loud an attention row is: a plugin that only waits for the restart is a note (mockup A2: hollow dot), the rest keep their severity. */
export function attentionTone(item: Pick<AttentionItem, 'kind' | 'severity'>): AttentionTone {
  return item.kind === 'pluginRestart' ? 'note' : item.severity
}

/** Counts by tone for the "Need attention" figure. */
export function toneCounts(tones: readonly AttentionTone[]): Record<AttentionTone, number> {
  const counts: Record<AttentionTone, number> = { err: 0, warn: 0, note: 0 }
  for (const t of tones) counts[t] += 1
  return counts
}

/** "16:20" or "1:02:03" for a position in ticks. */
export function clockText(ticks: number | null | undefined): string {
  const total = Math.max(0, Math.floor(ticksToMs(ticks) / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`
}

export type ReasonPart = 'video' | 'audio' | 'container' | 'subtitle' | 'other'

/** Every reason the server can send (SDK 1.0.2 / server 12.3); `web_admin_overview_reason_<name>` holds each text. */
export const KNOWN_REASONS = [
  'ContainerNotSupported',
  'VideoCodecNotSupported',
  'AudioCodecNotSupported',
  'SubtitleCodecNotSupported',
  'AudioIsExternal',
  'SecondaryAudioNotSupported',
  'VideoProfileNotSupported',
  'VideoLevelNotSupported',
  'VideoResolutionNotSupported',
  'VideoBitDepthNotSupported',
  'VideoFramerateNotSupported',
  'RefFramesNotSupported',
  'AnamorphicVideoNotSupported',
  'InterlacedVideoNotSupported',
  'AudioChannelsNotSupported',
  'AudioProfileNotSupported',
  'AudioSampleRateNotSupported',
  'AudioBitDepthNotSupported',
  'ContainerBitrateExceedsLimit',
  'VideoBitrateNotSupported',
  'AudioBitrateNotSupported',
  'UnknownVideoStreamInfo',
  'UnknownAudioStreamInfo',
  'DirectPlayError',
  'VideoRangeTypeNotSupported',
  'VideoCodecTagNotSupported',
  'StreamCountExceedsLimit',
  'VideoRotationNotSupported',
] as const

export interface ReasonRow {
  reason: string
  part: ReasonPart
  /** i18n key of the sentence; null for a reason this client does not know (the raw name is shown). */
  textKey: string | null
}

const known = new Set<string>(KNOWN_REASONS)

export function reasonPart(reason: string): ReasonPart {
  if (reason.startsWith('Subtitle')) return 'subtitle'
  if (reason.startsWith('Container')) return 'container'
  if (reason.startsWith('Audio') || reason === 'SecondaryAudioNotSupported' || reason === 'UnknownAudioStreamInfo') return 'audio'
  if (
    reason.startsWith('Video') ||
    reason === 'RefFramesNotSupported' ||
    reason === 'AnamorphicVideoNotSupported' ||
    reason === 'InterlacedVideoNotSupported' ||
    reason === 'UnknownVideoStreamInfo'
  )
    return 'video'
  return 'other'
}

/** The parts a transcoding session converts, in table order: from its reasons, else from the copied/converted flags. */
export function convertedParts(transcode: {
  reasons: readonly string[]
  isVideoDirect: boolean | null
  isAudioDirect: boolean | null
}): ReasonPart[] {
  const fromReasons = [...new Set(reasonRows(transcode.reasons).map((r) => r.part))]
  if (fromReasons.length > 0) return fromReasons
  const parts: ReasonPart[] = []
  if (transcode.isVideoDirect === false) parts.push('video')
  if (transcode.isAudioDirect === false) parts.push('audio')
  return parts
}

/** Reasons of a transcoding session as table rows: video first, then audio, container, subtitles, other. */
export function reasonRows(reasons: readonly string[]): ReasonRow[] {
  const order: ReasonPart[] = ['video', 'audio', 'container', 'subtitle', 'other']
  return [...new Set(reasons)]
    .map((reason) => ({
      reason,
      part: reasonPart(reason),
      textKey: known.has(reason) ? `web_admin_overview_reason_${reason}` : null,
    }))
    .sort((a, b) => order.indexOf(a.part) - order.indexOf(b.part))
}

/** Badge text key of an attention row, by what it is about. */
export function attentionTagKey(kind: AttentionKind | 'signIn'): string {
  switch (kind) {
    case 'restart':
      return 'web_admin_overview_tag_restart'
    case 'taskFailed':
      return 'web_admin_overview_tag_task'
    case 'diskFull':
      return 'web_admin_overview_tag_storage'
    case 'pluginRestart':
    case 'pluginBroken':
      return 'web_admin_overview_tag_plugin'
    case 'updateAvailable':
      return 'web_admin_overview_tag_update'
    case 'signIn':
      return 'web_admin_overview_tag_signin'
  }
}

export interface FailedSignIns {
  count: number
  /** Name of the newest failed entry ("Failed login attempt from <name>"). */
  latest: string
  /** Its date (ISO). */
  latestDate: string | null
}

/** Failed sign-ins (`Type === 'AuthenticationFailed'`) newer than `windowMs` (7 days); `nowMs` is passed in. Null when there are none. */
export function failedSignIns(
  entries: readonly ActivityLogEntry[] | undefined,
  nowMs: number,
  windowMs = FAILED_SIGNIN_WINDOW_MS,
): FailedSignIns | null {
  const recent = (entries ?? []).filter((e) => {
    if (e.Type !== 'AuthenticationFailed' || !e.Date) return false
    const t = Date.parse(e.Date)
    return !Number.isNaN(t) && nowMs - t <= windowMs
  })
  if (recent.length === 0) return null
  const newest = recent.reduce((a, b) => (Date.parse(b.Date ?? '') > Date.parse(a.Date ?? '') ? b : a))
  return { count: recent.length, latest: newest.Name ?? '', latestDate: newest.Date ?? null }
}

/** The buttons of a playing session's row (the full and the compact Now playing rows). */
export const playingActions = (row: NowPlayingRow, ownDeviceId: string, title: string, user: string): SessionActionsProps => ({
  sessionId: row.sessionId,
  playing: true,
  paused: row.isPaused,
  remote: row.supportsRemoteControl,
  canMessage: row.canMessage,
  own: row.deviceId != null && row.deviceId === ownDeviceId,
  title,
  user,
  device: row.deviceName ?? '',
  client: row.client ?? '',
  transcoding: row.playMethod === 'Transcode',
})
