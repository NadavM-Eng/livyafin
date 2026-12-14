// Small helpers of asking for access: the day a declined person may ask again, whether they may ask now, and what a failed ask says.
import { isSeerrAccessError, type MyAccess } from '../../api/seerrAccess'
import type { Translate } from '../../lib/format'

/** The day a declined person may ask again ("Tuesday, Dec 15"). */
export function askAgainDay(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { weekday: 'long', month: 'short', day: 'numeric' }).format(Date.parse(iso))
}

/** Can ask now: never asked, or declined and the wait is over. */
export function canAskNow(m: MyAccess, now: number): boolean {
  if (m.state === 'none') return true
  if (m.state !== 'declined') return false
  return !m.canAskAgainAt || Date.parse(m.canAskAgainAt) <= now
}

/** What a failed ask says: asked again too soon after a decline, or it did not go through. */
export function askErrorText(t: Translate, error: unknown): string | null {
  if (!error) return null
  return isSeerrAccessError(error, 'too_soon') ? t('web_request_access_too_soon') : t('web_request_access_failed')
}
