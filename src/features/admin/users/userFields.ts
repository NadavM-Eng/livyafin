// One user's plain policy settings as field lists (Profile, Playback, Permissions, Library access, Sign-in panels), stored under `policy` in the user page's draft; the panels add the rows that ask first or map values (administrator, deletion, password, lockout, streaming limit).
import type { UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'
import type { DraftEdits } from '../api/useDraft'
import type { Field } from '../ui/fieldList'
import { SYNCPLAY } from './userPolicy'

/** The part of the user page's draft the policy panels edit. */
export type PolicyDraft = DraftEdits<{ policy: UserPolicy }>

const sw = (k: keyof UserPolicy, label: string, more: { indent?: true; help?: true | string; defaultOn?: true; disabled?: boolean } = {}): Field => ({ path: ['policy', k], kind: 'switch', label, ...more })

/** Disable and Hide; your own account is never disabled by you, the reason under the row. */
export const profileFields = (self: boolean, disabledNow: boolean | undefined): Field[] => [
  sw('IsDisabled', 'web_admin_user_disable', { disabled: self && !disabledNow, help: self ? 'web_admin_user_self_body' : undefined }),
  sw('IsHidden', 'web_admin_user_hide'),
]

/** Before the streaming limit. */
export const PLAYBACK_FIELDS: readonly Field[] = [
  sw('EnableMediaPlayback', 'web_admin_user_media_playback'),
  sw('EnableAudioPlaybackTranscoding', 'web_admin_user_audio_transcoding', { indent: true }),
  sw('EnableVideoPlaybackTranscoding', 'web_admin_user_video_transcoding', { indent: true }),
  sw('EnablePlaybackRemuxing', 'web_admin_user_remuxing', { indent: true }),
  sw('ForceRemoteSourceTranscoding', 'web_admin_user_force_remote'),
]

/** After the streaming limit. */
export const SHARING_FIELDS: readonly Field[] = [
  { path: ['policy', 'SyncPlayAccess'], kind: 'select', label: 'web_admin_user_syncplay', options: SYNCPLAY, optionLabel: 'web_admin_user_syncplay_', fallback: 'CreateAndJoinGroups', width: 260 },
  sw('EnableRemoteControlOfOtherUsers', 'web_admin_user_remote_others'),
  sw('EnableSharedDeviceControl', 'web_admin_user_remote_shared'),
]

export const MANAGE_FIELDS: readonly Field[] = [
  sw('EnableCollectionManagement', 'web_admin_user_collections'),
  sw('EnableSubtitleManagement', 'web_admin_user_subtitles'),
  sw('EnableLyricManagement', 'web_admin_user_lyrics'),
  sw('EnableLiveTvAccess', 'web_admin_user_livetv'),
  sw('EnableLiveTvManagement', 'web_admin_user_livetv_manage'),
  sw('EnableContentDownloading', 'web_admin_user_downloads'),
]

// off: Jellyfin refuses this person's own name, password and preference changes from every app (security review 12, A1)
export const OWN_ACCOUNT_FIELDS: readonly Field[] = [sw('EnableUserPreferenceAccess', 'web_admin_user_own_account', { help: true, defaultOn: true })]

export const REMOTE_FIELDS: readonly Field[] = [sw('EnableRemoteAccess', 'web_admin_user_remote')]

/** Library access: the switch above the libraries list, and the one above the devices row. */
export const ALL_FOLDERS_FIELDS: readonly Field[] = [sw('EnableAllFolders', 'web_admin_user_all_libraries')]
export const ALL_DEVICES_FIELDS: readonly Field[] = [sw('EnableAllDevices', 'web_admin_user_all_devices')]

export const SESSIONS_FIELD: Field = { path: ['policy', 'MaxActiveSessions'], kind: 'number', label: 'web_admin_user_sessions', help: true, min: 0, max: 1000 }
