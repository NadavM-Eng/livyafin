// The shared body of the "Change name", "Change password" and "Change picture" dialogs, in the web kit's dialog: title, the fields, an error line, Cancel and Save; Enter in a field saves.
import { type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import { CircularProgress } from '../../../ui'
import { FormBanner } from '../../../ui/inputs/FormBanner'
import styles from './AccountDialog.module.css'

export type AccountDialogProps = {
  title: string
  saveLabel: string
  busy: boolean
  /** Save waits for something (a picture to place). */
  saveDisabled?: boolean
  /** A failure that belongs to no field. */
  error: string | null
  onSave: () => void
  onClose: () => void
  /** Marker: data-account-dialog. */
  kind: string
  children: ReactNode
}

export function AccountDialog({ title, saveLabel, busy, saveDisabled, error, onSave, onClose, kind, children }: AccountDialogProps) {
  const { t } = useTranslation()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!busy) onSave()
  }
  return (
    <WebDialog
      open
      title={title}
      onClose={onClose}
      busy={busy}
      buttons={
        <>
          <WebButton kind="text" onClick={onClose}>
            {t('cancel')}
          </WebButton>
          <WebButton kind="primary" disabled={busy || saveDisabled} onClick={onSave} data-account-save>
            {busy ? <CircularProgress size={20} label={t('loading')} /> : saveLabel}
          </WebButton>
        </>
      }
    >
      <form className={styles.body} onSubmit={submit} data-account-dialog={kind}>
        {children}
        {error && <FormBanner>{error}</FormBanner>}
        {/* lets Enter submit when no button inside the form is a submit button */}
        <button type="submit" hidden />
      </form>
    </WebDialog>
  )
}
