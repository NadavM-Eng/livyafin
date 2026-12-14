// "Ask for access" for someone whose Seerr account may browse but not request, in server mode (board RQ-No-Permission): a small dialog with one sentence, the optional note, Cancel and Ask for access.
import clsx from 'clsx'
import { useState } from 'react'
import { useSession } from '../../api/session'
import { DialogButtons } from '../../ui/web/DialogButtons'
import { WebButton } from '../../ui/web/WebButton'
import { WebDialog } from '../../ui/web/WebDialog'
import cal from '../../ui/webLook/webLook.module.css'
import { useTranslate } from '../common/useTranslate'
import { AccessNoteField } from './AccessNoteField'
import styles from './AskAccessDialog.module.css'
import { useAccessActions } from './accessQueries'
import { askErrorText } from './accessText'
import req from '../common/requests/requests.module.css'

export function AskAccessDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslate()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_request_access_dialog_title')} className={clsx(cal.cal, req.req)}>
      {open && <AskBody onClose={onClose} />}
    </WebDialog>
  )
}

function AskBody({ onClose }: { onClose: () => void }) {
  const { t } = useTranslate()
  const server = useSession()?.server.name ?? ''
  const { ask } = useAccessActions()
  const [note, setNote] = useState('')
  const error = askErrorText(t, ask.error)
  return (
    <div className={styles.body} data-request-access-dialog>
      <p className={styles.text}>{t('web_request_access_dialog_body', { server })}</p>
      <AccessNoteField value={note} onChange={setNote} disabled={ask.isPending} />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('cancel')}
        </WebButton>
        <WebButton kind="primary" disabled={ask.isPending} onClick={() => ask.mutate(note, { onSuccess: onClose })} data-request-access-send>
          {t('web_request_access_ask')}
        </WebButton>
      </DialogButtons>
    </div>
  )
}
