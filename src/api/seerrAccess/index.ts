// Entry point of Seerr access for the app and the admin panel: `seerrAccessApi` talks to our server's /wh-api/seerr-access (in development, the dev stack's real routes: tools/dev-stack/vite.ts).
//
// Usage: `await seerrAccessApi.viewer.mine()`, `await seerrAccessApi.admin.list(['waiting'])`; errors are SeerrAccessError.
import { getAppConfig } from '../config'
import { getSession } from '../session'
import { serverHidesPasswordState } from '../../lib/serverVersion'
import { createHttpSeerrAccessApi, type SeerrAccessApi } from './client'

export { SeerrAccessError, isSeerrAccessError } from './errors'
export type { SeerrAccessClientErrorCode } from './errors'
export type * from './types'
export { ACCESS_NOTE_MAX, ACCESS_REASONS, ACCESS_STATES, ASK_AGAIN_DAYS, SEERR_ACCESS_ERROR_STATUS, SEERR_ACCESS_ERRORS, SEERR_CONNECTION_STATES } from './types'
export type { SeerrAccessApi } from './client'

/** Our server acts for viewers in Seerr (/config.json `seerrServer: true`). */
export function seerrServerMode(): boolean {
  return getAppConfig().seerrServer === true
}

/** Seerr access as the app and the admin panel use it. */
export const seerrAccessApi: SeerrAccessApi = createHttpSeerrAccessApi({ authorization: () => getSession()?.api.authorizationHeader ?? null })

/**
 * For the sign-up and reset finish, wherever our server keeps the no-password list (with sign-up or Request content,
 * switched on or not: security review 17, M1): the call that puts the person on it before their password is emptied.
 * Read after the finish signs in, so the server's version is fresh; Jellyfin 10.11 says it itself
 * (UserDto.HasPassword), 12 and an unknown version get the list.
 */
export function noPasswordMarker(): (() => Promise<void>) | undefined {
  if (getAppConfig().noPasswordList !== true) return undefined
  return async () => {
    const v = getSession()?.server.version
    if (v && !serverHidesPasswordState(v)) return
    await seerrAccessApi.viewer.markNoPassword()
  }
}
