// Whether the server says if an account has a password: Jellyfin 10.11 does (UserDto.HasPassword); from 12.0 the field is obsolete and always true (UserDto.cs, security review 14 J2), so the panel claims nothing there.
import { parseServerVersion, serverHidesPasswordState } from '../../../lib/serverVersion'
import { useSystemInfo } from '../api/queries'

/** true before Jellyfin 12, false from 12, null while the version is unknown (the page then claims nothing either). */
export function passwordReported(version: string | null | undefined): boolean | null {
  return parseServerVersion(version) ? !serverHidesPasswordState(version) : null
}

export type PasswordState = 'set' | 'none' | 'unknown'

/** What the user page may say about an account's password: only a server that reports it gets "set" or "none". */
export function passwordState(hasPassword: boolean | null | undefined, reported: boolean | null): PasswordState {
  if (reported !== true || hasPassword == null) return 'unknown'
  return hasPassword ? 'set' : 'none'
}

export function usePasswordReported(): boolean | null {
  return passwordReported(useSystemInfo().data?.Version)
}
