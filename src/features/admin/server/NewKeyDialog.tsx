// The "New API key" dialog of the Server page: the app name the key is for, then Create.
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import { TextInput } from '../../../ui/web/TextInput'
import { Field } from '../../../ui/web/Field'

export function NewKeyDialog({ open, busy, onClose, onCreate }: { open: boolean; busy: boolean; onClose: () => void; onCreate: (app: string) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_server_new_key_title')} size="normal">
      {open && <NewKeyForm busy={busy} onClose={onClose} onCreate={onCreate} />}
    </WebDialog>
  )
}

function NewKeyForm({ busy, onClose, onCreate }: { busy: boolean; onClose: () => void; onCreate: (app: string) => void }) {
  const { t } = useTranslation()
  const [app, setApp] = useState('')
  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (app.trim() && !busy) onCreate(app.trim())
      }}
      data-admin-new-key
    >
      <Field label={t('web_admin_server_new_key_app')} help={t('web_admin_server_new_key_help')}>
        <TextInput value={app} onChange={setApp} label={t('web_admin_server_new_key_app')} width="full" autoFocus maxLength={64} />
      </Field>
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" type="submit" disabled={!app.trim() || busy}>
          {t('web_admin_server_create')}
        </WebButton>
      </DialogButtons>
    </form>
  )
}
