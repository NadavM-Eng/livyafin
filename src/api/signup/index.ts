// Entry point of the sign-up API for the app: `signupApi` talks to our server's /wh-api/signup (in development, the dev stack's real routes: tools/dev-stack/vite.ts).
//
// Usage: `await signupApi.admin.list(['pending'])`, `await signupApi.submit(body)`; errors are `SignupError` with a `code`.
import { getAppConfig } from '../config'
import { getSession } from '../session'
import { createHttpSignupApi } from './client'
import type { SignupApi } from './types'

export { SignupError, isSignupError } from './errors'
export type * from './types'
export { SIGNUP_STATES, SIGNUP_ERROR_CODES, MIN_FILL_MS, NOTE_MAX, USERNAME_MAX, USERNAME_MIN, isValidResetName, isValidUsername, mixesScripts } from './types'
export { solveBotCheck } from './solveBotCheck'
export { finishWithPassword, type FinishOptions } from './finish'

/** Our server has the sign-up and reset routes (/config.json `signup: true`). */
export function signupAvailable(): boolean {
  return getAppConfig().signup === true
}

/** The sign-up API the app uses. */
export const signupApi: SignupApi = createHttpSignupApi({ adminAuthorization: () => getSession()?.api.authorizationHeader ?? null })
