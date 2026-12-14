// Account names as Jellyfin compares them: one rule for "the same name" and "already taken", in the browser and on our server.

/** NFC on both sides, trimmed, then upper case without the browser's locale (in Turkish, 'admin' and 'ADMIN' would differ). */
export function sameName(a: string, b: string): boolean {
  return a.normalize('NFC').trim().toUpperCase() === b.normalize('NFC').trim().toUpperCase()
}

/**
 * True when the typed name matches one of `existing`; empty is never taken. Only a pre-check: Jellyfin still refuses a
 * duplicate with a 400, which every caller handles. A rename leaves its own name out at the call site (the library rename:
 * `typed.trim() !== own && nameTaken(typed, names)`, so a change of case only stays blocked).
 */
export function nameTaken(name: string, existing: readonly (string | null | undefined)[]): boolean {
  return name.trim() !== '' && existing.some((e) => sameName(e ?? '', name))
}
