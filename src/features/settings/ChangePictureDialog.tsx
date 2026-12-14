// "Change picture" / "Add a picture": choose or drop a picture, place the round crop (drag, wheel, + and −, arrow keys), Save sends the square inside the circle. The picture is always redrawn on a canvas, so it is small and carries no camera data (EXIF, location).
import { useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { pictureFailure } from '../../api/account'
import { useSession } from '../../api/session'
import { toast } from '../../app/toast'
import { dp } from '../../theme/scale'
import { CropView } from '../../ui/inputs/CropView'
import { useCropPicture } from '../../ui/inputs/useCropPicture'
import { WebButton } from '../../ui/web/WebButton'
import { AccountDialog } from '../common/account/AccountDialog'
import styles from './ChangePictureDialog.module.css'
import { setOwnPicture } from './ownPicture'
import { useFilePicker } from '../../ui/lib/useFilePicker'

/** The crop view's size (dp) at most. */
const VIEW_DP = 240

export function ChangePictureDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const session = useSession()
  const [over, setOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const pic = useCropPicture(dp(VIEW_DP), (unreadable) => setError(unreadable ? t('web_picture_unreadable') : null))
  const picker = useFilePicker('image/*', pic.choose)
  if (!session) return null

  const save = async () => {
    if (!pic.picture || busy) return
    setError(null)
    const blob = await pic.square()
    if (!blob) return setError(t('web_picture_unreadable'))
    setBusy(true)
    try {
      await setOwnPicture(session.api, session.server.id, session.user.id, blob)
      toast(t('web_picture_saved'))
      onClose()
    } catch (e) {
      setError(t(pictureFailure(e) === 'not-allowed' ? 'web_picture_not_allowed' : 'web_account_save_failed'))
    } finally {
      setBusy(false)
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    pic.choose(e.dataTransfer.files[0])
  }

  const fileField = (
    <input {...picker.props} />
  )
  return (
    <AccountDialog
      kind="picture"
      title={t('web_picture_title')}
      saveLabel={t('save')}
      busy={busy}
      saveDisabled={!pic.picture}
      error={error}
      onSave={() => void save()}
      onClose={onClose}
    >
      <div ref={pic.frame} className={styles.frame}>
        {!pic.picture ? (
          <button
            type="button"
            className={styles.zone}
            data-focusable
            data-over={over ? '' : undefined}
            onClick={picker.open}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
          >
            <span className={styles.zoneTitle}>{t('web_picture_choose')}</span>
            <span className={styles.zoneHint}>{t('web_picture_drop')}</span>
          </button>
        ) : (
          <div className={styles.place}>
            <CropView picture={pic.picture} onCrop={pic.setCrop} label={t('web_picture_how')} onDrop={onDrop} data-account-picture-crop />
            <div className={styles.tools}>
              <WebButton kind="text" label={t('web_picture_zoom_out')} onClick={() => pic.zoom(1 / 1.15)} icon>
                −
              </WebButton>
              <WebButton kind="text" label={t('web_picture_zoom_in')} onClick={() => pic.zoom(1.15)} icon>
                +
              </WebButton>
              <WebButton kind="outline" onClick={picker.open}>{t('web_picture_another')}</WebButton>
            </div>
            <p className={styles.how}>{t('web_picture_how')}</p>
          </div>
        )}
        {fileField}
      </div>
      <p className={styles.public}>{t('web_picture_public')}</p>
    </AccountDialog>
  )
}
