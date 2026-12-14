// Discover's step in front of the one request flow: 4K and, for advanced users, the quality profile and root folder; a film is then requested, a show goes on to Request content's seasons dialog.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { hasAdvancedData, requestServerId, type SeerrRequestData } from '../../api/seerr'
import { Button, Dialog, DialogPopup, LoadingPage } from '../../ui'
import type { RequestChoice } from '../common/requests/useRequestFlow'
import { ClickSwitch } from './ClickSwitch'
import styles from './RequestDialog.module.css'
import { RequestOptions } from './RequestOptions'

export type RequestOptionsDialogProps = {
  open: boolean
  kind: 'movie' | 'tv'
  /** null while the profiles / folders load */
  data: SeerrRequestData | null
  title: string
  requestEnabled: boolean
  request4kEnabled: boolean
  /** The choice; null for a show without options (the seasons dialog then asks for 4K itself). */
  onChoose: (c: RequestChoice | null) => void
  onClose: () => void
}

/**
 * Upstream `RequestMovieDialog` (RequestMovie.kt) and the options half of `RequestSeasonsDialog` (RequestSeasons.kt).
 * Without advanced data: a film asks "Request" / "Request in 4K" when both are allowed, else it is requested at once
 * (4K iff only 4K is allowed); a show goes straight to the seasons. With advanced data (users with REQUEST_ADVANCED):
 * the 4K switch (when both are allowed), the quality profile and root folder, then Submit (a film) or Choose seasons.
 */
export function RequestOptionsDialog({ open, kind, data, title, requestEnabled, request4kEnabled, onChoose, onClose }: RequestOptionsDialogProps) {
  const { t } = useTranslation()
  const chosen = useRef(false)
  const simple = data != null && !hasAdvancedData(data)
  const bothAllowed = requestEnabled && request4kEnabled
  // nothing to ask: a film with one way to request it, a show (the seasons dialog asks for 4K)
  const nothingToAsk = simple && (kind === 'tv' || !bothAllowed)

  useEffect(() => {
    if (!open) {
      chosen.current = false
      return
    }
    if (nothingToAsk && !chosen.current) {
      chosen.current = true
      onChoose(kind === 'tv' ? null : { is4k: request4kEnabled })
    }
  }, [open, nothingToAsk, kind, request4kEnabled, onChoose])

  if (!open) return null
  if (data == null) {
    return (
      <Dialog open onClose={onClose} variant="basic" label={title}>
        <LoadingPage label={t('loading')} className={styles.loading} />
      </Dialog>
    )
  }
  if (nothingToAsk) return null
  if (simple) {
    return (
      <DialogPopup
        open
        title={title}
        onClose={onClose}
        dismissOnClick={false}
        items={[
          { key: 'hd', headline: t('request'), onSelect: () => onChoose({ is4k: false }) },
          { key: '4k', headline: t('request_4k'), onSelect: () => onChoose({ is4k: true }) },
        ]}
      />
    )
  }
  return <AdvancedOptions kind={kind} data={data} title={title} bothAllowed={bothAllowed} requestEnabled={requestEnabled} onChoose={onChoose} onClose={onClose} />
}

function AdvancedOptions({
  kind,
  data,
  title,
  bothAllowed,
  requestEnabled,
  onChoose,
  onClose,
}: {
  kind: 'movie' | 'tv'
  data: SeerrRequestData
  title: string
  bothAllowed: boolean
  requestEnabled: boolean
  onChoose: (c: RequestChoice) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [is4k, setIs4k] = useState(!requestEnabled)
  const profiles = is4k ? data.profiles4k : data.profiles
  const folders = is4k ? data.rootFolders4k : data.rootFolders
  const [choice, setChoice] = useState(() => defaults(data, !requestEnabled))
  const switch4k = (v: boolean) => {
    setIs4k(v)
    setChoice(defaults(data, v))
  }
  const choose = () => {
    const profileId = choice.profile?.id ?? null
    const rootFolder = choice.folder?.path ?? null
    onChoose({ is4k, profileId, rootFolder, serverId: requestServerId(profileId, rootFolder, is4k, data.serverId, data.server4kId) })
  }
  return (
    <Dialog open onClose={onClose} variant="basic" label={title}>
      <div className={styles.body}>
        <h2 className={styles.title} dir="auto">
          {title}
        </h2>
        <div className={styles.topRow}>
          {bothAllowed ? <ClickSwitch label={t('request_4k')} checked={is4k} onChange={switch4k} /> : <span />}
          <Button onClick={choose}>{kind === 'tv' ? t('web_request_request_show') : t('submit')}</Button>
        </div>
        <RequestOptions
          profiles={profiles}
          folders={folders}
          profile={choice.profile}
          folder={choice.folder}
          onProfile={(p) => setChoice((c) => ({ ...c, profile: p }))}
          onFolder={(f) => setChoice((c) => ({ ...c, folder: f }))}
        />
      </div>
    </Dialog>
  )
}

/** The default-flagged profile / folder, else the first (for the 4K or normal server). */
function defaults(data: SeerrRequestData, is4k: boolean) {
  const profiles = is4k ? data.profiles4k : data.profiles
  const folders = is4k ? data.rootFolders4k : data.rootFolders
  return {
    profile: profiles.find((p) => p.isDefault) ?? profiles[0] ?? null,
    folder: folders.find((f) => f.isDefault) ?? folders[0] ?? null,
  }
}
