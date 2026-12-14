// The splash screen picture dialog (board S-Server-Libraries): drop or choose a picture, see it, then Upload.
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import { PictureDrop } from '../ui/PictureDrop'

export function SplashDialog({ open, busy, onClose, onUpload }: { open: boolean; busy: boolean; onClose: () => void; onUpload: (file: File) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_server_splash')} busy={busy} size="form">
      {open && <SplashForm busy={busy} onClose={onClose} onUpload={onUpload} />}
    </WebDialog>
  )
}

function SplashForm({ busy, onClose, onUpload }: { busy: boolean; onClose: () => void; onUpload: (file: File) => void }) {
  const { t } = useTranslation()
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])
  return (
    <div className={form.form} data-admin-splash-dialog>
      <PictureDrop
        preview={url}
        onFile={(f) => {
          setFile(f)
          setUrl(URL.createObjectURL(f))
        }}
        hint={t('web_admin_server_splash_hint')}
        marker="splash"
      />
      <DialogButtons>
        <WebButton kind="text" onClick={onClose} disabled={busy}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" disabled={!file} loading={busy} onClick={() => file && onUpload(file)} data-admin-splash-upload>
          {t('web_admin_server_upload')}
        </WebButton>
      </DialogButtons>
    </div>
  )
}
