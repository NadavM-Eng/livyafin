// Pure view model of a session that is playing: who, what, where, how far, and how it is transcoded.
import type { SessionInfoDto } from '@jellyfin/sdk/lib/generated-client/models'
import { percentOf } from './ticks'
import type { TFunction } from 'i18next'

export interface NowPlayingTranscode {
  /** 0..100 or null when the server does not report it. */
  completionPercent: number | null
  reasons: string[]
  videoCodec: string | null
  audioCodec: string | null
  container: string | null
  isVideoDirect: boolean | null
  isAudioDirect: boolean | null
  bitrate: number | null
  width: number | null
  height: number | null
  hardwareAcceleration: string | null
}

export interface NowPlayingRow {
  sessionId: string
  userId: string | null
  userName: string | null
  client: string | null
  deviceName: string | null
  /** The device id the session reports; the app's own session carries the id of this browser. */
  deviceId: string | null
  /** The session takes remote control (play state) commands. */
  supportsRemoteControl: boolean
  /** The session can show a message (`DisplayMessage`). */
  canMessage: boolean
  itemId: string | null
  itemType: string | null
  /** Item name (episode or movie title, track name). */
  name: string | null
  /** Series name for an episode, album or first artist for a track. */
  parentName: string | null
  seasonNumber: number | null
  episodeNumber: number | null
  year: number | null
  positionTicks: number
  runtimeTicks: number | null
  /** Play position as 0..100 of the runtime (0 when the runtime is unknown). */
  positionPercent: number
  isPaused: boolean
  /** `DirectPlay`, `DirectStream` or `Transcode`. */
  playMethod: string | null
  transcode: NowPlayingTranscode | null
}

/** Every nested field is optional on the wire; nothing here assumes one is present. */
export function toNowPlaying(session: SessionInfoDto): NowPlayingRow | null {
  const item = session.NowPlayingItem
  if (!item || !session.Id) return null
  const t = session.TranscodingInfo
  const position = session.PlayState?.PositionTicks ?? 0
  return {
    sessionId: session.Id,
    userId: session.UserId ?? null,
    userName: session.UserName ?? null,
    client: session.Client ?? null,
    deviceName: session.DeviceName ?? null,
    deviceId: session.DeviceId ?? null,
    supportsRemoteControl: session.SupportsRemoteControl === true,
    canMessage: session.SupportsRemoteControl === true && (session.SupportedCommands ?? []).some((c) => String(c) === 'DisplayMessage'),
    itemId: item.Id ?? null,
    itemType: item.Type ?? null,
    name: item.Name ?? null,
    parentName: item.SeriesName ?? item.Album ?? item.AlbumArtist ?? item.Artists?.[0] ?? null,
    seasonNumber: item.ParentIndexNumber ?? null,
    episodeNumber: item.IndexNumber ?? null,
    year: item.ProductionYear ?? null,
    positionTicks: position,
    runtimeTicks: item.RunTimeTicks ?? null,
    positionPercent: percentOf(position, item.RunTimeTicks),
    isPaused: session.PlayState?.IsPaused ?? false,
    playMethod: session.PlayState?.PlayMethod ?? null,
    transcode: t
      ? {
          completionPercent: t.CompletionPercentage == null ? null : Math.min(100, Math.max(0, t.CompletionPercentage)),
          reasons: (t.TranscodeReasons ?? []).map(String),
          videoCodec: t.VideoCodec ?? null,
          audioCodec: t.AudioCodec ?? null,
          container: t.Container ?? null,
          isVideoDirect: t.IsVideoDirect ?? null,
          isAudioDirect: t.IsAudioDirect ?? null,
          bitrate: t.Bitrate ?? null,
          width: t.Width ?? null,
          height: t.Height ?? null,
          hardwareAcceleration: t.HardwareAccelerationType == null ? null : String(t.HardwareAccelerationType),
        }
      : null,
  }
}

/**
 * The order live sessions are listed in: by person, then device, then session id. The server lists them by their
 * last activity, which every progress report changes, so with two people playing the rows swapped places every few
 * seconds; this order only changes when a session starts or stops.
 */
export function sessionOrder(
  a: { userName?: string | null; deviceName?: string | null; sessionId?: string | null },
  b: { userName?: string | null; deviceName?: string | null; sessionId?: string | null },
): number {
  const text = (x: string | null | undefined) => x ?? ''
  return (
    text(a.userName).localeCompare(text(b.userName), undefined, { sensitivity: 'base', numeric: true }) ||
    text(a.deviceName).localeCompare(text(b.deviceName), undefined, { sensitivity: 'base', numeric: true }) ||
    (text(a.sessionId) < text(b.sessionId) ? -1 : text(a.sessionId) > text(b.sessionId) ? 1 : 0)
  )
}

export function toNowPlayingRows(sessions: readonly SessionInfoDto[] | undefined): NowPlayingRow[] {
  return (sessions ?? [])
    .flatMap((s) => {
      const row = toNowPlaying(s)
      return row ? [row] : []
    })
    .sort(sessionOrder)
}

export interface IdleSession {
  sessionId: string
  userId: string
  userName: string
  client: string | null
  deviceName: string | null
  lastActivity: string | null
  supportsRemoteControl: boolean
  canMessage: boolean
}

/** Signed-in sessions of a user that play nothing, in the live-session order (person, device, id: it does not move with activity). */
export function idleSessions(sessions: readonly SessionInfoDto[] | undefined): IdleSession[] {
  return idleList(sessions).sort(sessionOrder)
}

function idleList(sessions: readonly SessionInfoDto[] | undefined): IdleSession[] {
  return (sessions ?? []).flatMap((s) =>
    !s.NowPlayingItem && s.Id && s.UserId && s.UserName && !/^0+$/.test(s.UserId)
      ? [
          {
            sessionId: s.Id,
            userId: s.UserId,
            userName: s.UserName,
            client: s.Client ?? null,
            deviceName: s.DeviceName ?? null,
            lastActivity: s.LastActivityDate ?? null,
            supportsRemoteControl: s.SupportsRemoteControl === true,
            canMessage: s.SupportsRemoteControl === true && (s.SupportedCommands ?? []).some((c) => String(c) === 'DisplayMessage'),
          },
        ]
      : [],
  )
}

/** What is playing, split for the row: the title (a series or album for an episode or track) and the short detail after it. */
export function streamTitle(row: NowPlayingRow, t: TFunction): { title: string; detail: string } {
  const title = row.parentName ?? row.name ?? t('web_admin_overview_unknown_item')
  const detail =
    row.seasonNumber != null && row.episodeNumber != null
      ? t('web_admin_overview_episode_short', { p1: row.seasonNumber, p2: row.episodeNumber })
      : row.parentName
        ? (row.name ?? '')
        : row.itemType === 'Movie'
          ? t('web_admin_overview_film')
          : row.year != null
            ? String(row.year)
            : ''
  return { title, detail }
}
