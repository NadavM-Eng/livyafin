// The admin Live TV page (boards L-LiveTv, L-LiveTv-empty, L-LiveTv-busy): figures, tuners with their channels and state, guide providers with their mapped channels, channels without a guide, and the recording settings as one draft with the Save bar. Never recordings or timers.
import type { ListingsProviderInfo, LiveTvOptions, TunerHostInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useApi } from '../../../api/session'
import { REFRESH_GUIDE_KEY, liveTvKeys, saveLiveTvSettings, useChannelCount, useLiveTvConfig, useProviderReadings, useRefreshGuide, useRemoveProvider, useRemoveTuner, useTunerTypes } from '../api/livetv'
import { useScheduledTasks } from '../api/queries'
import { useDraft } from '../api/useDraft'
import { useDraftSave } from '../api/useDraftSave'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { DashPage, PageBar } from '../ui/PageBar'
import { SaveBar } from '../ui/SaveBar'
import { StatTile, StatTiles, TileIcon } from '../ui/StatTile'
import styles from './LiveTv.module.css'
import { isRecordingField, providerName, summarize, type MappingReading } from './liveTvModel'
import { EmptyState } from '../ui/EmptyState'
import { MappingDialog, type MappingTarget } from './MappingDialog'
import { ProviderDialog, type ProviderDialogTarget } from './ProviderDialog'
import { ProviderRows } from './ProviderRows'
import { RecordingPanel } from './RecordingPanel'
import { TunerDialog, type TunerDialogTarget } from './TunerDialog'
import { TunerRows } from './TunerRows'
import { shortNumber } from '../ui/shortNumber'
import { pageGate } from '../ui/pageGate'

export default function LiveTvAdminPage() {
  const { t, i18n } = useTranslation()
  const api = useApi()
  const qc = useQueryClient()
  const config = useLiveTvConfig()
  const types = useTunerTypes()
  const channelCount = useChannelCount()
  const tasks = useScheduledTasks()
  const refresh = useRefreshGuide()
  const removeTuner = useRemoveTuner()
  const removeProvider = useRemoveProvider()
  const tuners = useMemo(() => config.data?.TunerHosts ?? [], [config.data])
  const providers = useMemo(() => config.data?.ListingProviders ?? [], [config.data])
  const readings = useProviderReadings(providers.map((p) => p.Id ?? ''))
  const draft = useDraft<LiveTvOptions>(config.data)
  const { saving, error: saveError, save: saveDraft } = useDraftSave(draft)
  const [tunerDialog, setTunerDialog] = useState<TunerDialogTarget>(null)
  const [providerDialog, setProviderDialog] = useState<ProviderDialogTarget>(null)
  const [mapping, setMapping] = useState<MappingTarget>(null)
  const [removingTuner, setRemovingTuner] = useState<TunerHostInfo | null>(null)
  const [removingProvider, setRemovingProvider] = useState<ListingsProviderInfo | null>(null)

  const readingMap = new Map<string, MappingReading>(providers.map((p, i) => [p.Id ?? '', readings[i]?.isError ? 'failed' : (readings[i]?.data ?? null)]))
  const summary = summarize(tuners, providers, readingMap)
  const guideTask = (tasks.data ?? []).find((x) => x.Key === REFRESH_GUIDE_KEY)
  const guideRunning = guideTask?.State === 'Running'

  const refreshButton = (
    <WebButton kind="text" onClick={() => refresh.mutate(undefined, { onSuccess: () => notice(t('web_admin_livetv_refresh_started')) })} loading={refresh.isPending || guideRunning} data-admin-livetv-refresh>
      {!(refresh.isPending || guideRunning) && <LineIcon name="refresh" />}
      {guideRunning ? t('web_admin_livetv_refreshing', { p1: Math.round(guideTask?.CurrentProgressPercentage ?? 0) }) : t('web_admin_livetv_refresh')}
    </WebButton>
  )
  const empty = config.data != null && tuners.length === 0 && providers.length === 0
  const bar = <PageBar title={t('web_admin_livetv_title')} end={config.data && !empty ? refreshButton : undefined} />

  const gated = pageGate('livetv', bar, [config], !!config.data && !!draft.value)
  // the second test only tells TypeScript what the gate already checked
  if (gated || !config.data) return gated

  const typeList = types.data ?? []
  const nameOf = (x: TunerHostInfo) => x.FriendlyName || x.Url || ''
  const openMapping = (provider: ListingsProviderInfo, filter: 'all' | 'none') => setMapping({ provider, name: providerName(provider), filter })
  const changedKeys = new Set(draft.changes.map((c) => String(c.path[0])))

  const save = () =>
    saveDraft(async () => {
      await saveLiveTvSettings(api, draft.changes.filter((c) => isRecordingField(String(c.path[0]))))
      await qc.invalidateQueries({ queryKey: liveTvKeys.config() })
    }, t('web_admin_livetv_saved'))

  const dialogs = (
    <>
      <TunerDialog target={tunerDialog} types={typeList} onClose={() => setTunerDialog(null)} />
      <ProviderDialog target={providerDialog} tuners={tuners} onClose={() => setProviderDialog(null)} />
      <MappingDialog target={mapping} tuners={tuners} onClose={() => setMapping(null)} />
      <Confirm
        open={removingTuner != null}
        tone="danger"
        title={t('web_admin_livetv_remove_tuner_title', { p1: removingTuner ? nameOf(removingTuner) : '' })}
        body={t('web_admin_livetv_remove_tuner_body')}
        confirmLabel={t('web_admin_livetv_remove_tuner_button')}
        busy={removeTuner.isPending}
        onCancel={() => setRemovingTuner(null)}
        onConfirm={() => {
          const x = removingTuner
          if (!x?.Id) return
          removeTuner.mutate(x.Id, {
            onSuccess: () => notice(t('web_admin_livetv_removed', { p1: nameOf(x) })),
            onSettled: () => setRemovingTuner(null),
          })
        }}
        marker="admin-livetv-remove-tuner"
      />
      <Confirm
        open={removingProvider != null}
        tone="danger"
        title={t('web_admin_livetv_remove_provider_title', { p1: removingProvider ? providerName(removingProvider) : '' })}
        body={t('web_admin_livetv_remove_provider_body')}
        confirmLabel={t('web_admin_livetv_remove_provider_button')}
        busy={removeProvider.isPending}
        onCancel={() => setRemovingProvider(null)}
        onConfirm={() => {
          const p = removingProvider
          if (!p?.Id) return
          removeProvider.mutate(p.Id, {
            onSuccess: () => notice(t('web_admin_livetv_removed', { p1: providerName(p) })),
            onSettled: () => setRemovingProvider(null),
          })
        }}
        marker="admin-livetv-remove-provider"
      />
    </>
  )

  if (empty) {
    return (
      <DashPage name="livetv">
        {bar}
        <p className={styles.banner} data-admin-livetv-not-set-up>
          <LineIcon name="info" size={22} />
          <span>
            <strong className={styles.bannerStrong}>{t('web_admin_livetv_not_set_up')}</strong> <span className={styles.quiet}>{t('web_admin_livetv_not_set_up_text')}</span>
          </span>
        </p>
        <div className={styles.halves}>
          <section className={styles.emptyPanel} aria-labelledby="livetv-tuners-empty" data-admin-panel="tuners">
            <h2 id="livetv-tuners-empty" className={styles.panelTitle}>
              {t('web_admin_livetv_tuners')}
            </h2>
            <EmptyState
              icon="tv"
              title={t('web_admin_livetv_no_tuner')}
              hint={t('web_admin_livetv_no_tuner_text')}
              action={
                <WebButton kind="primary" onClick={() => setTunerDialog('new')} data-admin-livetv-add-tuner>
                  {t('web_admin_livetv_add_tuner')}
                </WebButton>
              }
            />
          </section>
          <section className={styles.emptyPanel} aria-labelledby="livetv-providers-empty" data-admin-panel="providers">
            <h2 id="livetv-providers-empty" className={styles.panelTitle}>
              {t('web_admin_livetv_providers')}
            </h2>
            <EmptyState
              icon="calendar"
              title={t('web_admin_livetv_no_provider')}
              hint={t('web_admin_livetv_no_provider_text')}
              action={
                <WebButton kind="outline" disabled data-admin-livetv-add-provider>
                  {t('web_admin_livetv_add_provider')}
                </WebButton>
              }
            />
            <p className={styles.firstNote}>{t('web_admin_livetv_add_tuner_first')}</p>
          </section>
        </div>
        {dialogs}
      </DashPage>
    )
  }

  const v = draft.value
  const dash = '–'
  return (
    <DashPage name="livetv">
      {bar}
      <StatTiles label={t('web_admin_livetv_tiles')}>
        <StatTile
          name="tuners"
          icon={<TileIcon name="tv" />}
          value={String(tuners.length)}
          caption={summary.offline > 0 ? t('web_admin_livetv_tile_tuners_offline', { count: summary.offline }) : t('web_admin_livetv_tile_tuners')}
        />
        <StatTile name="channels" icon={<TileIcon name="playCircle" />} value={channelCount.data != null ? shortNumber(channelCount.data, i18n.language) : dash} caption={t('web_admin_livetv_tile_channels')} />
        <StatTile name="with-guide" icon={<TileIcon name="calendar" />} value={summary.loading && summary.withGuide === 0 ? dash : shortNumber(summary.withGuide, i18n.language)} caption={t('web_admin_livetv_tile_with_guide')} />
        <StatTile
          name="guide-days"
          icon={<TileIcon name="time" />}
          value={config.data.GuideDays ? t('web_admin_livetv_days', { count: config.data.GuideDays }) : t('web_admin_livetv_auto')}
          caption={t(config.data.GuideDays ? 'web_admin_livetv_tile_guide_data' : 'web_admin_livetv_tile_guide_days')}
        />
      </StatTiles>

      <TunerRows rows={summary.tuners} types={typeList} onAdd={() => setTunerDialog('new')} onEdit={(x) => setTunerDialog(x)} onRemove={setRemovingTuner} />
      <ProviderRows
        rows={summary.providers}
        tuners={tuners}
        summary={summary}
        canAdd={tuners.length > 0}
        nameOf={providerName}
        onAdd={() => setProviderDialog('new')}
        onEdit={(p) => setProviderDialog(p)}
        onMap={(p) => openMapping(p, 'all')}
        onMapUnguided={(p) => openMapping(p, 'none')}
        onRemove={setRemovingProvider}
      />
      <div className={styles.recordingRow}>
        <RecordingPanel value={v} changed={(k) => changedKeys.has(k)} set={(k, x) => draft.set([k], x)} />
        <p className={styles.note}>
          <LineIcon name="info" size={18} />
          <span>{t('web_admin_livetv_note')}</span>
        </p>
      </div>
      <SaveBar
        busy={saving}
        error={saveError}
        dirty={draft.dirty}
        changeCount={changedKeys.size}
        names={[...changedKeys].map((k) => t(`web_admin_livetv_change_${k}`, { defaultValue: k }))}
        onSave={() => void save()}
        onDiscard={draft.reset}
        blocker={draft.blocker}
      />
      {dialogs}
    </DashPage>
  )
}

