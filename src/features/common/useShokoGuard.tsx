// The "Shoko isn't running" check before an action that would let other sites' details replace Shoko's (Identify, Replace all): asks Shokofin only for a Shoko title, and only Shokofin's clear "down" stops to ask.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useApi } from '../../api/session'
import { askShoko, shokoDown } from './shoko'
import { Confirm } from '../../ui/web/Confirm'

/** `guard(isShoko, proceed)`: proceeds at once for any other title; `element` is the warning, when it is up. */
export function useShokoGuard() {
  const { t } = useTranslation()
  const api = useApi()
  const [held, setHeld] = useState<(() => void) | null>(null)
  const [checking, setChecking] = useState(false)

  const guard = async (isShoko: boolean, proceed: () => void) => {
    if (!isShoko) return proceed()
    setChecking(true)
    const answer = await askShoko(api)
    setChecking(false)
    if (shokoDown(answer)) setHeld(() => proceed)
    else proceed()
  }

  const element = held ? (
    <Confirm
      open
      tone="danger"
      title={t('web_shoko_down_title')}
      body={t('web_shoko_down_body')}
      cancelLabel={t('cancel')}
      confirmLabel={t('web_shoko_down_go')}
      onCancel={() => setHeld(null)}
      onConfirm={() => {
        setHeld(null)
        held()
      }}
    />
  ) : null

  return { guard, checking, element }
}
