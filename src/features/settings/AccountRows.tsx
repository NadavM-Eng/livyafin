// The "Change name", "Change password", "Change picture" and "Remove picture" rows of Settings > Profile (web only); each opens its dialog. Hidden where Jellyfin refuses the account its own changes.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mayEditOwnAccount, ownPasswordState, pictureFailure } from '../../api/account'
import { removeOwnPicture } from './ownPicture'
import { toast } from '../../app/toast'
import { ChangePictureDialog } from './ChangePictureDialog'
import { useSession } from '../../api/session'
import { ChangeNameDialog } from './ChangeNameDialog'
import { ChangePasswordDialog } from '../common/account/ChangePasswordDialog'
import { ClickPreference } from '../../ui/prefs/ClickPreference'
import { Confirm } from '../../ui/web/Confirm'

export function ChangeNamePreference() {
  const { t } = useTranslation()
  const session = useSession()
  const [open, setOpen] = useState(false)
  if (!mayEditOwnAccount(session?.userDto)) return null
  return (
    <>
      <ClickPreference id="WebChangeName" title={t('web_change_name')} summary={session?.user.name ?? undefined} onClick={() => setOpen(true)} />
      {open && <ChangeNameDialog onClose={() => setOpen(false)} />}
    </>
  )
}

export function ChangePasswordPreference() {
  const { t } = useTranslation()
  const session = useSession()
  const [open, setOpen] = useState(false)
  if (!mayEditOwnAccount(session?.userDto)) return null
  // Jellyfin 12 does not say whether there is a password: "Change password" there, with the current one optional
  const none = ownPasswordState(session?.userDto, session?.server.version) === 'none'
  return (
    <>
      <ClickPreference id="WebChangePassword" title={t(none ? 'web_set_password' : 'web_change_password')} onClick={() => setOpen(true)} />
      {open && <ChangePasswordDialog onClose={() => setOpen(false)} />}
    </>
  )
}

export function ChangePicturePreference() {
  const { t } = useTranslation()
  const session = useSession()
  const [open, setOpen] = useState(false)
  if (!mayEditOwnAccount(session?.userDto)) return null
  const has = !!session?.user.primaryImageTag
  return (
    <>
      <ClickPreference id="WebChangePicture" title={t(has ? 'web_change_picture' : 'web_add_picture')} onClick={() => setOpen(true)} />
      {open && <ChangePictureDialog onClose={() => setOpen(false)} />}
    </>
  )
}

/** Only where there is a picture to remove; it asks first. */
export function RemovePicturePreference() {
  const { t } = useTranslation()
  const session = useSession()
  const [confirm, setConfirm] = useState(false)
  if (!mayEditOwnAccount(session?.userDto) || !session?.user.primaryImageTag) return null
  const remove = async () => {
    setConfirm(false)
    try {
      await removeOwnPicture(session.api, session.server.id, session.user.id)
      toast(t('web_picture_removed'))
    } catch (e) {
      toast(t(pictureFailure(e) === 'not-allowed' ? 'web_picture_not_allowed' : 'web_picture_remove_failed'))
    }
  }
  return (
    <>
      <ClickPreference id="WebRemovePicture" title={t('web_remove_picture')} onClick={() => setConfirm(true)} />
      <Confirm
        tone="danger"
        open={confirm}
        title={t('web_remove_picture')}
        body={t('web_picture_remove_body')}
        cancelLabel={t('cancel')}
        confirmLabel={t('remove')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void remove()}
      />
    </>
  )
}
