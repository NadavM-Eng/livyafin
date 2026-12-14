// "Set a password" under the "This account can't request content" message: opens the password dialog in place; once saved the Seerr session is asked again by the dialog.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { ChangePasswordDialog } from '../account/ChangePasswordDialog'
import { useMaySetPassword } from './useMaySetPassword'

export function SetPasswordAction({ style }: { style: 'cal' | 'ui' }) {
  const { t } = useTranslation()
  const may = useMaySetPassword()
  const [open, setOpen] = useState(false)
  if (!may) return null
  return (
    <>
      {style === 'cal' ? (
        <WebButton kind="primary" onClick={() => setOpen(true)} data-request-set-password>
          {t('web_set_password')}
        </WebButton>
      ) : (
        <WebButton kind="default" onClick={() => setOpen(true)}>{t('web_set_password')}</WebButton>
      )}
      {open && <ChangePasswordDialog onClose={() => setOpen(false)} />}
    </>
  )
}
