// The sign-up API's error type: the server's `{ code, message }` with its HTTP status, plus two client-only codes.
import { OwnApiError } from '../ownApi.ts'
import { SIGNUP_ERROR_STATUS, type SignupErrorCode } from './types.ts'

/** `network`: no answer at all; `unknown`: an answer that is not the API's error shape. Neither comes from the server. */
export type SignupClientErrorCode = SignupErrorCode | 'network' | 'unknown'

export class SignupError extends OwnApiError<SignupClientErrorCode> {
  constructor(code: SignupClientErrorCode, message: string, status?: number, retryAfterS: number | null = null) {
    super('SignupError', code, message, status ?? (code === 'network' || code === 'unknown' ? 0 : SIGNUP_ERROR_STATUS[code]), retryAfterS)
  }
}

/** True for a SignupError, optionally of one of the given codes. */
export function isSignupError(e: unknown, ...codes: SignupClientErrorCode[]): e is SignupError {
  return e instanceof SignupError && (codes.length === 0 || codes.includes(e.code))
}
