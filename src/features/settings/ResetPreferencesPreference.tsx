import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '../../app/toast'
import { prefsFollowAccount, resetPrefs } from '../../stores/preferences'
import { ClickPreference } from '../../ui/prefs/ClickPreference'
import { Confirm } from '../../ui/web/Confirm'

/** Web-only "Reset preferences" row: every setting of this device back to its default, after a confirmation. */
export function ResetPreferencesPreference({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <ClickPreference id={id} title={title} onClick={() => setConfirm(true)} />
      <Confirm
        tone="danger"
        open={confirm}
        title={title}
        body={t(prefsFollowAccount() ? 'web_reset_preferences_body_synced' : 'web_reset_preferences_body')}
        cancelLabel={t('cancel')}
        confirmLabel={t('reset')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          resetPrefs('all')
          toast(t('web_preferences_reset'))
        }}
      />
    </>
  )
}
