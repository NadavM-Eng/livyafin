// The admin Server page (design D, board P-Server): General, Branding and About beside Paths and storage and API keys, the restart and shut-down strips, and one draft for the configuration and branding with the Save/Discard bar.
import type { BrandingOptionsDto, ServerConfiguration } from '@jellyfin/sdk/lib/generated-client/models'
import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useApi } from '../../../api/session'
import { useSystemInfo } from '../api/queries'
import { saveServer, serverKeys, useBranding, useServerConfig } from '../api/server'
import { draftPart, useDraft } from '../api/useDraft'
import { useDraftSave } from '../api/useDraftSave'
import { RequestServiceSummary } from '../seerrAccess/RequestServiceSummary'
import { isForbiddenError } from '../shell/gate'
import { AdminForbidden } from '../ui/AdminForbidden'
import { BlockError, BlockLoading } from '../ui/BlockStates'
import { DashPage, PageBar } from '../ui/PageBar'
import { PanelColumns } from '../ui/Panel'
import { SaveBar } from '../ui/SaveBar'
import { ApiKeysPanel } from './ApiKeysPanel'
import { ServerAboutPanel } from './ServerAboutPanel'
import { ServerBrandingPanel } from './ServerBrandingPanel'
import { ServerGeneralPanel } from './ServerGeneralPanel'
import { ServerPathsPanel } from './ServerPathsPanel'
import { ServerPowerStrips } from './ServerPowerStrips'

interface ServerDraft {
  config: ServerConfiguration
  branding: BrandingOptionsDto
}

export default function ServerPage() {
  const { t } = useTranslation()
  const api = useApi()
  const qc = useQueryClient()
  const info = useSystemInfo()
  const config = useServerConfig()
  const branding = useBranding()

  const serverValue = useMemo((): ServerDraft | undefined => (config.data && branding.data ? { config: config.data, branding: branding.data } : undefined), [config.data, branding.data])
  const draft = useDraft<ServerDraft>(serverValue)
  const { saving, error: saveError, save: saveDraft } = useDraftSave(draft)

  if ([config, branding].some((q) => q.isError && isForbiddenError(q.error))) {
    return (
      <DashPage name="server">
        <PageBar title={t('web_admin_server_title')} />
        <AdminForbidden />
      </DashPage>
    )
  }

  // the server's name may be Hebrew or Arabic: it keeps its own direction inside the line
  const sub = info.data ? (
    <>
      <bdi dir="auto">{info.data.ServerName}</bdi>
      {' · '}
      <bdi dir="ltr">
        Jellyfin {info.data.Version ?? ''}
        {[info.data.OperatingSystemDisplayName ?? info.data.OperatingSystem, info.data.SystemArchitecture].filter(Boolean).length > 0 &&
          ` · ${[info.data.OperatingSystemDisplayName ?? info.data.OperatingSystem, info.data.SystemArchitecture].filter(Boolean).join(' ')}`}
      </bdi>
    </>
  ) : undefined
  const bar = <PageBar title={t('web_admin_server_title')} sub={sub} />

  if (!serverValue) {
    return (
      <DashPage name="server">
        {bar}
        {config.isError || branding.isError ? <BlockError onRetry={() => void Promise.all([config.refetch(), branding.refetch()])} /> : <BlockLoading />}
      </DashPage>
    )
  }

  const changedKeys = new Set(draft.changes.map((ch) => String(ch.path[1])))

  const save = () =>
    saveDraft(async () => {
      const cfg = draft.changes.filter((ch) => ch.path[0] === 'config').map((ch) => ({ path: ch.path.slice(1), value: ch.value }))
      const br = draft.changes.filter((ch) => ch.path[0] === 'branding').map((ch) => ({ path: ch.path.slice(1), value: ch.value }))
      await saveServer(api, cfg, br)
      await Promise.all([
        qc.invalidateQueries({ queryKey: serverKeys.config() }),
        qc.invalidateQueries({ queryKey: serverKeys.branding() }),
        qc.invalidateQueries({ queryKey: serverKeys.languages() }),
        info.refetch(),
      ])
    }, t('web_admin_server_saved'))

  return (
    <DashPage name="server">
      {bar}
      <PanelColumns
        start={
          <>
            <ServerGeneralPanel draft={draft} serverName={info.data?.ServerName ?? undefined} />
            <ServerBrandingPanel branding={draftPart(draft, 'branding')} />
            <ServerAboutPanel info={info.data} />
          </>
        }
        end={
          <>
            <RequestServiceSummary />
            <ServerPathsPanel config={draftPart(draft, 'config')} />
            <ApiKeysPanel />
          </>
        }
      />
      <ServerPowerStrips />

      <SaveBar
        busy={saving}
        error={saveError}
        dirty={draft.dirty}
        changeCount={changedKeys.size}
        names={[...changedKeys].map((k) => t(`web_admin_server_change_${k}`, { defaultValue: k }))}
        onSave={() => void save()}
        onDiscard={draft.reset}
        blocker={draft.blocker}
      />
    </DashPage>
  )
}
