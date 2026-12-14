// The Playback page's plain settings as field lists (resume, trickplay generation, trickplay pictures); its streaming limit, picture widths and tile size are drawn by the page.
import type { ProcessPriorityClass, TrickplayScanBehavior } from '@jellyfin/sdk/lib/generated-client/models'
import type { Field } from '../ui/fieldList'

const PRIORITIES: readonly ProcessPriorityClass[] = ['High', 'AboveNormal', 'Normal', 'BelowNormal', 'Idle']
const SCANS: readonly TrickplayScanBehavior[] = ['NonBlocking', 'Blocking']

export const RESUME_FIELDS: readonly Field[] = [
  { path: ['MinResumePct'], kind: 'number', label: 'web_admin_playback_min_resume_pct', help: true, unit: '%', min: 0, max: 100 },
  { path: ['MaxResumePct'], kind: 'number', label: 'web_admin_playback_max_resume_pct', help: true, unit: '%', min: 1, max: 100 },
  { path: ['MinResumeDurationSeconds'], kind: 'number', label: 'web_admin_playback_min_resume_duration', help: true, unitKey: 'web_admin_playback_unit_s', min: 0 },
  { path: ['MinAudiobookResume'], kind: 'number', label: 'web_admin_playback_min_audiobook', help: true, unitKey: 'web_admin_playback_unit_min', min: 0, max: 100 },
  { path: ['MaxAudiobookResume'], kind: 'number', label: 'web_admin_playback_max_audiobook', help: true, unitKey: 'web_admin_playback_unit_min', min: 1, max: 100 },
]

export const TRICKPLAY_GENERATION_FIELDS: readonly Field[] = [
  { path: ['TrickplayOptions', 'EnableHwAcceleration'], kind: 'switch', label: 'web_admin_playback_tp_hw_decoding' },
  { path: ['TrickplayOptions', 'EnableHwEncoding'], kind: 'switch', label: 'web_admin_playback_tp_hw_encoding', help: true },
  { path: ['TrickplayOptions', 'EnableKeyFrameOnlyExtraction'], kind: 'switch', label: 'web_admin_playback_tp_key_frames', help: true },
  { path: ['TrickplayOptions', 'ScanBehavior'], kind: 'select', label: 'web_admin_playback_tp_scan', options: SCANS, optionLabel: 'web_admin_playback_scan_', fallback: 'NonBlocking', width: 200, name: 'scan' },
  { path: ['TrickplayOptions', 'ProcessPriority'], kind: 'select', label: 'web_admin_playback_tp_priority', options: PRIORITIES, optionLabel: 'web_admin_playback_priority_', fallback: 'BelowNormal', width: 200, name: 'priority' },
]

/** Before the widths and tile rows. */
export const TRICKPLAY_INTERVAL_FIELDS: readonly Field[] = [{ path: ['TrickplayOptions', 'Interval'], kind: 'number', label: 'web_admin_playback_tp_interval', unit: 'ms', min: 1, empty: 'min' }]

/** After the widths and tile rows. */
export const TRICKPLAY_QUALITY_FIELDS: readonly Field[] = [
  { path: ['TrickplayOptions', 'JpegQuality'], kind: 'number', label: 'web_admin_playback_tp_jpeg', min: 1, max: 100, empty: 'min' },
  { path: ['TrickplayOptions', 'Qscale'], kind: 'number', label: 'web_admin_playback_tp_qscale', min: 2, max: 31, empty: 'min' },
  { path: ['TrickplayOptions', 'ProcessThreads'], kind: 'number', label: 'web_admin_playback_tp_threads', min: 0, empty: 'min' },
]
