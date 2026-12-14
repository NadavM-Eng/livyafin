// Approves another device's Quick Connect code as the signed-in person (Jellyfin's POST /QuickConnect/Authorize): the one call behind every approve button, run only from a click.
import type { Api } from '@jellyfin/sdk'
import { getAuthenticationApi } from '@jellyfin/sdk/lib/utils/api/authentication-api'
import { httpStatus } from '../../lib/errors'

/**
 * `wrong`: Jellyfin did not approve this code (it answers 404 for an unknown or expired code, 400 for a malformed one);
 * `error`: no usable answer, so the code may still be right.
 */
export async function approveQuickConnect(api: Api, userId: string, code: string): Promise<'ok' | 'wrong' | 'error'> {
  try {
    return (await getAuthenticationApi(api).authorizeQuickConnect({ code, userId })).data === true ? 'ok' : 'wrong'
  } catch (err) {
    const status = httpStatus(err)
    return status === 404 || status === 400 ? 'wrong' : 'error'
  }
}
