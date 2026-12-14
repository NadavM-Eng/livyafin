// Request content for someone with no Seerr account, in server mode (boards RQ-Access): ask for access with an optional note, wait (checked every minute), approved (opens the page), or declined (the owner's note, and when to ask again).
import { useState } from 'react'
import { useSession } from '../../api/session'
import { useNow } from '../../lib/useNow'
import { WebButton } from '../../ui/web/WebButton'
import { useTranslate } from '../common/useTranslate'
import { qcAskedAgo } from '../../api/qcPopup/qcPopupText'
import { AccessNoteField } from './AccessNoteField'
import { askAgainDay, askErrorText, canAskNow } from './accessText'
import { useAccessActions, useShownAccess } from './accessQueries'
import styles from './AccessPanel.module.css'
import { LoadingRows } from './LoadingRows'
import { RequestState } from './RequestState'
import { ServiceError } from './ServiceError'

export function AccessPanel() {
  const { t, locale } = useTranslate()
  const server = useSession()?.server.name ?? ''
  const { mine: m, isPending, refetch } = useShownAccess(true)
  const { ask, cancel } = useAccessActions()
  const [note, setNote] = useState('')
  // "Asked 5 minutes ago" moves on by itself
  const now = useNow(30_000)

  if (isPending) return <LoadingRows />
  if (!m) return <ServiceError onRetry={() => void refetch()} />

  const sendAsk = () =>
    ask.mutate(note, {
      onSuccess: () => setNote(''),
    })
  const askError = askErrorText(t, ask.error)

  switch (m.state) {
    case 'waiting':
      return (
        <RequestState icon="clock" tone="link" title={t('web_request_access_waiting_title')} body={t('web_request_access_waiting_body', { server })} state="access-waiting">
          <div className={styles.column}>
            <span className={styles.asked} data-request-access-asked>
              <span className={styles.spinner} aria-hidden />
              {t('web_request_access_asked_ago', { when: qcAskedAgo(Date.parse(m.at ?? ''), now, locale) })}
            </span>
            <WebButton kind="outline" className={styles.cancel} disabled={cancel.isPending} onClick={() => cancel.mutate()} data-request-access-cancel>
              {t('web_request_access_cancel')}
            </WebButton>
          </div>
        </RequestState>
      )
    case 'approved':
      return (
        <RequestState icon="check" tone="ok" title={t('web_request_access_ok_title')} state="access-approved">
          <span className={styles.asked}>
            <span className={styles.spinner} aria-hidden />
            {t('web_request_access_ok_body')}
          </span>
        </RequestState>
      )
    case 'declined': {
      const open = canAskNow(m, now)
      return (
        <RequestState icon="info" title={t('web_request_access_no_title')} body={t('web_request_access_no_body')} state="access-declined">
          <div className={styles.column}>
            {m.ownerNote && (
              <span className={styles.ownerNote} dir="auto" data-request-access-owner-note>
                {t('web_request_access_owner_note', { note: m.ownerNote })}
              </span>
            )}
            {!open && m.canAskAgainAt && <span className={styles.small}>{t('web_request_access_again_on', { day: askAgainDay(m.canAskAgainAt, locale) })}</span>}
            {open && <AccessNoteField value={note} onChange={setNote} disabled={ask.isPending} />}
            <WebButton kind="outline" disabled={!open || ask.isPending} onClick={sendAsk} data-request-access-again>
              {t('web_request_access_again')}
            </WebButton>
            {askError && <span className={styles.error} role="alert">{askError}</span>}
          </div>
        </RequestState>
      )
    }
    default:
      return (
        <RequestState icon="key" tone="link" title={t('web_request_access_title')} body={t('web_request_access_body')} state="access-ask">
          <div className={styles.column}>
            <AccessNoteField value={note} onChange={setNote} disabled={ask.isPending} />
            <WebButton kind="primary" disabled={ask.isPending} onClick={sendAsk} data-request-access-ask>
              {t('web_request_access_ask')}
            </WebButton>
            {askError && <span className={styles.error} role="alert">{askError}</span>}
          </div>
        </RequestState>
      )
  }
}
