// "Picture for Sam" (board S-Overview-Users): choose a picture (drop or "Choose a file"), then place the round crop on it (drag to move, wheel or +/− to zoom, arrow keys to move), and Save picture uploads the square inside the circle.
import { useTranslation } from 'react-i18next'
import { CropView } from '../../../ui/inputs/CropView'
import { useCropPicture } from '../../../ui/inputs/useCropPicture'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import { PictureDrop, pictureProblem } from '../ui/PictureDrop'
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import styles from './PictureDialog.module.css'
import { useFilePicker } from '../../../ui/lib/useFilePicker'

/** The crop view's size in CSS pixels at most. */
const VIEW = 160

export function PictureDialog({ open, name, busy, onClose, onSave }: { open: boolean; name: string; busy: boolean; onClose: () => void; onSave: (picture: Blob) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_user_picture_title', { p1: name })} busy={busy} size="normal">
      {open && <PictureForm busy={busy} onClose={onClose} onSave={onSave} />}
    </WebDialog>
  )
}

function PictureForm({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (picture: Blob) => void }) {
  const { t } = useTranslation()
  const pic = useCropPicture(VIEW)
  const choose = (file: File) => {
    if (!pictureProblem(file)) pic.choose(file)
  }
  const picker = useFilePicker('image/jpeg,image/png,image/webp', (file) => file && choose(file))
  const save = () => void pic.square().then((blob) => blob && onSave(blob))

  return (
    <div ref={pic.frame} className={form.form} data-admin-picture-dialog>
      {!pic.picture ? (
        <PictureDrop onFile={choose} shape="wide" marker="user" />
      ) : (
        <div className={styles.place}>
          <CropView picture={pic.picture} onCrop={pic.setCrop} label={t('web_admin_user_picture_how')} className={styles.crop} data-admin-picture-crop />
          <div className={styles.side}>
            <p className={form.help}>{t('web_admin_user_picture_how')}</p>
            <WebButton kind="outline" onClick={picker.open}>
              {t('web_admin_kit_picture_another')}
            </WebButton>
            <input {...picker.props} />
          </div>
        </div>
      )}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose} disabled={busy}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" onClick={save} disabled={!pic.picture} loading={busy} data-admin-picture-save>
          {t('web_admin_user_picture_save')}
        </WebButton>
      </DialogButtons>
    </div>
  )
}
