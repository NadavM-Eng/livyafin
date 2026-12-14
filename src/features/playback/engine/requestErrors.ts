// Turns a failed server request of the player (the item, PlaybackInfo) into its error: a title the server no longer has, a server that did not answer in time, or a load failure.
import type { PlaybackError } from './types'
import { httpStatus } from '../../../lib/errors'

/** How long the player waits for one answer of the server before it says so (the item, PlaybackInfo). */
export const SERVER_ANSWER_TIMEOUT_MS = 30_000

/** axios reports its own timeout as ECONNABORTED (older) or ETIMEDOUT (transitional.clarifyTimeoutError). */
function isTimeout(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return code === 'ECONNABORTED' || code === 'ETIMEDOUT' || (err as { name?: unknown } | null)?.name === 'TimeoutError'
}

export function requestError(err: unknown): PlaybackError {
  const status = httpStatus(err)
  if (status === 404) return { kind: 'unavailable', detail: 'HTTP 404' }
  if (isTimeout(err)) return { kind: 'timeout' }
  return { kind: 'load-failed', detail: err instanceof Error ? err.message : String(err) }
}
