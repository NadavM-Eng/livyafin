// Discover's request options: the quality profiles and root folders, loaded when a request starts (advanced users only; a failure toasts and the request goes on without them). Sending, cancelling and errors are the one request flow's.
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EMPTY_REQUEST_DATA, getProfilesAndFolders, useSeerrSession, type SeerrRequestData } from '../../api/seerr'
import { toast } from '../../app/toast'
import { errorMessage } from '../../lib/errors'

export function useRequestOptions(type: 'movie' | 'tv') {
  const { t, i18n } = useTranslation()
  const { user } = useSeerrSession()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<SeerrRequestData | null>(null)

  const start = useCallback(() => {
    setOpen(true)
    // Upstream never resets the loaded data, so a reopened dialog shows the previous lists until the new fetch lands.
    getProfilesAndFolders(type, user, i18n.language)
      .then(setData)
      .catch((e: unknown) => {
        toast(t('web_seerr_profiles_error', { p1: errorMessage(e) }), { long: true })
        setData(EMPTY_REQUEST_DATA)
      })
  }, [type, user, i18n.language, t])

  const close = useCallback(() => setOpen(false), [])
  return { open, data, start, close }
}
