// The admin panel's subject list: path and label key of each subject, in the side navigation's order, and which subject a path belongs to.
import { nav } from '../../../app/nav'

export type SubjectId =
  | 'overview'
  | 'server'
  | 'users'
  | 'libraries'
  | 'playback'
  | 'devices'
  | 'statistics'
  | 'plugins'
  | 'maintenance'
  | 'livetv'
  | 'network'

export interface Subject {
  id: SubjectId
  path: string
  /** i18n key of the name (src/i18n/extra/admin/en/shell.json) */
  labelKey: string
  /** extra path prefixes that belong to the subject (Devices and Activity share one entry) */
  alsoPrefixes?: readonly string[]
}

/** Order is the order of the side navigation. */
export const SUBJECTS: readonly Subject[] = [
  { id: 'overview', path: nav.admin.overview(), labelKey: 'web_admin_shell_subject_overview' },
  { id: 'server', path: nav.admin.server(), labelKey: 'web_admin_shell_subject_server' },
  { id: 'users', path: nav.admin.users(), labelKey: 'web_admin_shell_subject_users' },
  { id: 'libraries', path: nav.admin.libraries(), labelKey: 'web_admin_shell_subject_libraries' },
  { id: 'playback', path: nav.admin.playback(), labelKey: 'web_admin_shell_subject_playback' },
  {
    id: 'devices',
    // the owner's main wish is what each person watched and when: the side menu opens the Activity tab
    path: nav.admin.activity(),
    labelKey: 'web_admin_shell_subject_devices',
    alsoPrefixes: [nav.admin.devices()],
  },
  { id: 'statistics', path: nav.admin.statistics(), labelKey: 'web_admin_shell_subject_statistics' },
  { id: 'plugins', path: nav.admin.plugins(), labelKey: 'web_admin_shell_subject_plugins' },
  { id: 'maintenance', path: '/admin/maintenance', labelKey: 'web_admin_shell_subject_maintenance' },
  { id: 'livetv', path: nav.admin.liveTv(), labelKey: 'web_admin_shell_subject_livetv' },
  { id: 'network', path: nav.admin.network(), labelKey: 'web_admin_shell_subject_network' },
]

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`)

/** The subject a path belongs to (any admin page), or null outside /admin. */
export function subjectForPath(pathname: string, subjects: readonly Subject[] = SUBJECTS): Subject | null {
  const p = pathname.split('?')[0].replace(/\/+$/, '') || '/'
  if (p === nav.admin.overview()) return subjects.find((s) => s.id === 'overview') ?? null
  return subjects.find((s) => s.id !== 'overview' && [s.path, ...(s.alsoPrefixes ?? [])].some((x) => under(p, x))) ?? null
}
