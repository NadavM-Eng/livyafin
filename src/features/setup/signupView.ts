// The sign-up and reset pages' rules without any screen: which view a request's status leads to, the form's checks, and "2 hours ago".
import type { TFunction } from 'i18next'
import { relativeTime } from '../../lib/relativeTime'
import { nameProblem, type NameProblem } from '../../api/account'
import { NOTE_MAX, type SignupStatus } from '../../api/signup'
import { sameName } from '../../lib/names'

/** What the person's page shows for a stored request. */
export type RequestView = 'waiting' | 'choose-password' | 'link-expired' | 'rejected' | 'no-answer' | 'finished' | 'gone'

/** The view for a status; `gone` when the server no longer knows the ticket (a new link replaced it, or it was erased). */
export function viewOf(status: SignupStatus | 'gone'): RequestView {
  if (status === 'gone') return 'gone'
  switch (status.state) {
    case 'pending':
      return 'waiting'
    case 'approved':
      return status.linkExpired ? 'link-expired' : 'choose-password'
    case 'rejected':
      return 'rejected'
    case 'expired':
      return 'no-answer'
    case 'done':
      return 'finished'
    case 'withdrawn':
      return 'gone'
  }
}

type NoteProblem = 'missing' | 'long'

export type FormErrors = { username?: NameProblem; note?: NoteProblem }

/** The note of a sign-up or a reset request ("Who are you?"): required, at most NOTE_MAX characters. */
export function noteProblem(note: string): NoteProblem | null {
  const n = note.trim()
  if (!n) return 'missing'
  return [...n].length > NOTE_MAX ? 'long' : null
}

/** The form's own checks, before anything is sent (the server applies the same rules). */
export function checkSignupForm(v: { username: string; note: string }): FormErrors {
  const errors: FormErrors = {}
  const username = nameProblem(v.username)
  if (username) errors.username = username
  const note = noteProblem(v.note)
  if (note) errors.note = note
  return errors
}

/** "2 hours ago" in the page's language; "this minute" under a minute. */
export function sentAgo(sentAt: number, now: number, locale: string): string {
  return relativeTime(-Math.max(0, now - sentAt), locale, { round: Math.floor })
}

/** True when the owner gave the account another name than the one asked for (compared as Jellyfin does). */
export function wasRenamed(askedName: string, finalName: string | null): boolean {
  if (!askedName || !finalName) return false
  return !sameName(askedName, finalName)
}

/**
 * True while the sign-in page shows the request card: a stored request whose answer is still loading, or any view but
 * finished or gone. The card then takes the place of "Create an account", so nobody sends a second request (designer,
 * flow test G07). A failed status read shows no card, so the button stays.
 */
export function requestCardShows(hasStored: boolean, status: SignupStatus | 'gone' | undefined, failed: boolean): boolean {
  if (!hasStored) return false
  if (status === undefined) return !failed
  const view = viewOf(status)
  return view !== 'finished' && view !== 'gone'
}

/**
 * "in 40 minutes", "in 2 hours", "tomorrow": how long the server asks to wait before the next request, rounded up, in
 * the page's language (owner: the real wait, not always "tomorrow").
 */
export function waitText(seconds: number, locale: string): string {
  return relativeTime(Math.max(60_000, seconds * 1000), locale, { round: Math.ceil })
}

/** The banner for a refused request: the real wait when the server said it. */
export function limitMessage(t: TFunction, retryAfterS: number | null, locale: string): string {
  return retryAfterS ? t('web_signup_err_limit_wait', { when: waitText(retryAfterS, locale) }) : t('web_signup_err_limit')
}
