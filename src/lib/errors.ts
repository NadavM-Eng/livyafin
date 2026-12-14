// The HTTP status and the readable message of a failed request, read from whatever was thrown.

/** The HTTP status an axios-style error carries, or null (no response, or not an error of a request). */
export function httpStatus(err: unknown): number | null {
  const s = (err as { response?: { status?: unknown } } | null | undefined)?.response?.status
  return typeof s === 'number' ? s : null
}

/** The message of a thrown value; `String(err)` when it is not an Error or its message is empty. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  return String(err)
}
