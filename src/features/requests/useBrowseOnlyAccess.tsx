// Request content for a Seerr account that may browse but not request, in server mode (board RQ-No-Permission): the quiet note under the search, what the row buttons do instead of Request (open the ask dialog), and the page opening once approved.
import { useState, type ReactNode } from 'react'
import { useTranslate } from '../common/useTranslate'
import styles from './AccessPanel.module.css'
import { askAgainDay, canAskNow } from './accessText'
import { AskAccessDialog } from './AskAccessDialog'
import { useShownAccess } from './accessQueries'
import { LineIcon } from '../../ui/web/LineIcon'

export interface BrowseOnlyAccess {
  /** The note under the search; null when the account may request. */
  note: ReactNode
  /** What a row's Request button does instead (opens the dialog); null while the ask waits or cannot be made. */
  ask: (() => void) | null
  /** Why Request is disabled when it cannot be asked for (waiting, or declined until a day). */
  reason: string | null
  dialog: ReactNode
}

export function useBrowseOnlyAccess(browseOnly: boolean): BrowseOnlyAccess {
  const { t, locale } = useTranslate()
  const { mine } = useShownAccess(browseOnly)
  const [open, setOpen] = useState(false)
  // read once per mount: a declined person's day to ask again is days away, not seconds
  const [now] = useState(() => Date.now())

  if (!browseOnly) return { note: null, ask: null, reason: null, dialog: null }

  const state = mine?.state ?? 'none'
  const askable = mine ? canAskNow(mine, now) : true
  const text =
    state === 'waiting'
      ? t('web_request_access_waiting_short')
      : state === 'approved'
        ? t('web_request_access_ok_title')
        : state === 'declined' && !askable && mine?.canAskAgainAt
          ? `${t('web_request_access_no_title')}. ${t('web_request_access_again_on', { day: askAgainDay(mine.canAskAgainAt, locale) })}`
          : t('web_request_access_browse_only')
  const icon = state === 'waiting' ? 'clock' : state === 'approved' ? 'check' : 'key'
  const note = (
    <div className={styles.note} role="note" data-request-access-browse={state}>
      <span className={state === 'approved' ? styles.noteIconOk : styles.noteIcon}>
        <LineIcon name={icon} size={20} strokeWidth={1.8} />
      </span>
      <span>
        {text}
        {state === 'declined' && mine?.ownerNote && (
          <span className={styles.noteOwner} dir="auto">
            {t('web_request_access_owner_note', { note: mine.ownerNote })}
          </span>
        )}
      </span>
    </div>
  )
  const canOpen = askable && state !== 'waiting' && state !== 'approved'
  return {
    note,
    ask: canOpen ? () => setOpen(true) : null,
    reason: canOpen ? null : text,
    dialog: <AskAccessDialog open={open} onClose={() => setOpen(false)} />,
  }
}
