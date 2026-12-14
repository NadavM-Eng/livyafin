// One person's policy worked out without React: the choices the page offers (unrated kinds, SyncPlay, parental ratings, sign-in providers) and the Save bar's names for what changed.
import type { ParentalRating, SyncPlayUserAccessType, UnratedItem, UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'
import type { TFunction } from 'i18next'

export const UNRATED: readonly UnratedItem[] = ['Book', 'ChannelContent', 'LiveTvChannel', 'Movie', 'Music', 'Trailer', 'Series']
export const SYNCPLAY: readonly SyncPlayUserAccessType[] = ['CreateAndJoinGroups', 'JoinGroups', 'None']

/** The short name each changed policy field shows in the Save bar. */
const CHANGE_KEYS: Partial<Record<keyof UserPolicy | 'name', string>> = {
  name: 'web_admin_user_change_name',
  IsAdministrator: 'web_admin_user_change_admin',
  IsDisabled: 'web_admin_user_change_disabled',
  IsHidden: 'web_admin_user_change_hidden',
  EnableCollectionManagement: 'web_admin_user_collections',
  EnableSubtitleManagement: 'web_admin_user_subtitles',
  EnableLyricManagement: 'web_admin_user_lyrics',
  EnableLiveTvAccess: 'web_admin_user_livetv',
  EnableLiveTvManagement: 'web_admin_user_livetv_manage',
  EnableContentDownloading: 'web_admin_user_downloads',
  EnableContentDeletion: 'web_admin_user_change_deletion',
  EnableContentDeletionFromFolders: 'web_admin_user_change_deletion',
  EnableUserPreferenceAccess: 'web_admin_user_own_account',
  EnableAllFolders: 'web_admin_user_change_folders',
  EnabledFolders: 'web_admin_user_change_folders',
  EnableAllChannels: 'web_admin_user_change_channels',
  EnabledChannels: 'web_admin_user_change_channels',
  EnableAllDevices: 'web_admin_user_change_devices',
  EnabledDevices: 'web_admin_user_change_devices',
  EnableMediaPlayback: 'web_admin_user_media_playback',
  EnableAudioPlaybackTranscoding: 'web_admin_user_audio_transcoding',
  EnableVideoPlaybackTranscoding: 'web_admin_user_video_transcoding',
  EnablePlaybackRemuxing: 'web_admin_user_remuxing',
  ForceRemoteSourceTranscoding: 'web_admin_user_force_remote',
  RemoteClientBitrateLimit: 'web_admin_user_change_bitrate',
  SyncPlayAccess: 'web_admin_user_change_syncplay',
  EnableRemoteControlOfOtherUsers: 'web_admin_user_remote_others',
  EnableSharedDeviceControl: 'web_admin_user_remote_shared',
  MaxParentalRating: 'web_admin_user_change_rating',
  BlockUnratedItems: 'web_admin_user_change_unrated',
  AllowedTags: 'web_admin_user_change_allowed_tags',
  BlockedTags: 'web_admin_user_change_blocked_tags',
  AccessSchedules: 'web_admin_user_change_schedule',
  EnableRemoteAccess: 'web_admin_user_remote',
  LoginAttemptsBeforeLockout: 'web_admin_user_change_lockout',
  MaxActiveSessions: 'web_admin_user_change_sessions',
  AuthenticationProviderId: 'web_admin_user_change_auth',
  PasswordResetProviderId: 'web_admin_user_change_reset',
}

/** The Save bar's names for the changed fields ("name" or a policy field), lower-cased at the start. */
export function userChangeNames(keys: Iterable<string>, t: TFunction): string[] {
  return [...keys].map((k) => (CHANGE_KEYS[k as keyof UserPolicy] ? t(CHANGE_KEYS[k as keyof UserPolicy]!) : k)).map((s) => s.charAt(0).toLocaleLowerCase() + s.slice(1))
}

/** The parental rating limits, one per value with up to three names each; the current limit stays listed even when the server no longer offers it. */
export function ratingOptions(ratings: readonly ParentalRating[] | undefined, current: number | null | undefined, noLimit: string) {
  const byValue = new Map<number, string[]>()
  for (const r of ratings ?? []) {
    if (r.Value == null || !r.Name) continue
    byValue.set(r.Value, [...(byValue.get(r.Value) ?? []), r.Name])
  }
  const opts = [...byValue.entries()].sort((a, b) => a[0] - b[0]).map(([value, names]) => ({ value: String(value), label: names.slice(0, 3).join(' / ') }))
  if (current != null && !byValue.has(current)) opts.push({ value: String(current), label: String(current) })
  return [{ value: '', label: noLimit }, ...opts]
}

/** A provider select's options; the current id stays listed even when the server no longer offers it. */
export function providerOptions(list: readonly { Name?: string | null; Id?: string | null }[] | undefined, current: string) {
  const opts = (list ?? []).filter((p) => p.Id).map((p) => ({ value: p.Id!, label: p.Name ?? p.Id! }))
  if (current && !opts.some((o) => o.value === current)) opts.push({ value: current, label: current.split('.').pop() ?? current })
  return opts
}
