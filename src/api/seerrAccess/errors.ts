// The Seerr access API's error type: the server's `{ code, message }` with its HTTP status, plus two client-only codes.
import { OwnApiError } from '../ownApi'
import { SEERR_ACCESS_ERROR_STATUS, type SeerrAccessErrorCode } from './types'

/** `network`: no answer at all. `unknown` is in the server's list too, for an answer that is not this API's shape. */
export type SeerrAccessClientErrorCode = SeerrAccessErrorCode | 'network'

export class SeerrAccessError extends OwnApiError<SeerrAccessClientErrorCode> {
  constructor(code: SeerrAccessClientErrorCode, message: string, status?: number, retryAfterS: number | null = null) {
    super('SeerrAccessError', code, message, status ?? (code === 'network' ? 0 : SEERR_ACCESS_ERROR_STATUS[code]), retryAfterS)
  }
}

/** True for a SeerrAccessError, optionally of one of the given codes. */
export function isSeerrAccessError(e: unknown, ...codes: SeerrAccessClientErrorCode[]): e is SeerrAccessError {
  return e instanceof SeerrAccessError && (codes.length === 0 || codes.includes(e.code))
}
