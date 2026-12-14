// The plays, sign-ins and libraries the admin statistics read, as the api layer returns them (from the Playback Reporting plugin or the core activity log).

/** One play, from the Playback Reporting plugin (app, method, seconds known) or the core activity log (only time, user, item). */
export interface PlayEvent {
  /** UTC milliseconds. */
  at: number
  userId: string | null
  itemId: string | null
  /** Client name ("Wholphin", "Jellyfin Web"); null from the activity log. */
  client: string | null
  /** How the server delivered it; null from the activity log. */
  method: 'direct' | 'transcode' | null
  /** Seconds watched; null from the activity log. */
  seconds: number | null
}

export interface SignInEvent {
  at: number
  /** Null for a failed attempt (the server writes an empty user id). */
  userId: string | null
  failed: boolean
}

export type StatsSource = 'plugin' | 'core'

export interface LibraryRef {
  id: string
  name: string
}
