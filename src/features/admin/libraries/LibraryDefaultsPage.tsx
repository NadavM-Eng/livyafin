// "Defaults for all libraries" (design D, board P-LibraryDefaults): display and grouping, chapter images, metadata language and NFO files, from the server configuration and its `metadata` and `xbmcmetadata` sections, on one draft with the Save/Discard bar.
import type { ImageResolution, MetadataConfiguration, ServerConfiguration, XbmcMetadataOptions } from '@jellyfin/sdk/lib/generated-client/models'
import { getSystemApi } from '@jellyfin/sdk/lib/utils/api/system-api'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { nav } from '../../../app/nav'
import { useApi } from '../../../api/session'
import { updateConfig } from '../api/configQueue'
import { adminKey } from '../api/keys'
import { useCountries, useCultures } from '../api/libraries'
import { namedConfigResource, serverConfigResource } from '../api/resources'
import { serverKeys, useServerConfig } from '../api/server'
import { useDraft } from '../api/useDraft'
import { useDraftSave } from '../api/useDraftSave'
import { useUsersList } from '../api/users'
import { FormRow } from '../../../ui/web/FormRow'
import { DashPage, PageBar } from '../ui/PageBar'
import { Panel, PanelColumns, PanelNote } from '../ui/Panel'
import { SaveBar } from '../ui/SaveBar'
import { Select } from '../../../ui/web/Select'
import { pageGate } from '../ui/pageGate'
import { FieldRows } from '../ui/FieldRows'
import { labelKeys, type Field } from '../ui/fieldList'
import { CHAPTER_INTERVAL, DISPLAY_FIELDS, NFO_FIELDS } from './libraryDefaultsFields'

interface DefaultsDraft {
  system: ServerConfiguration
  metadata: MetadataConfiguration
  nfo: XbmcMetadataOptions
}

const RESOLUTIONS: readonly ImageResolution[] = ['MatchSource', 'P2160', 'P1440', 'P1080', 'P720', 'P480', 'P360', 'P240', 'P144']

function useNamed<T>(key: string) {
  const api = useApi()
  return useQuery({
    queryKey: adminKey('libraries', 'named', key),
    staleTime: 0,
    retry: false,
    queryFn: async () => (await getSystemApi(api).getNamedConfiguration({ key })).data as unknown as T,
  })
}

export default function LibraryDefaultsPage() {
  const { t } = useTranslation()
  const api = useApi()
  const qc = useQueryClient()
  const system = useServerConfig()
  const metadata = useNamed<MetadataConfiguration>('metadata')
  const nfo = useNamed<XbmcMetadataOptions>('xbmcmetadata')
  const users = useUsersList()
  const cultures = useCultures()
  const countries = useCountries()
  const serverValue = useMemo((): DefaultsDraft | undefined => (system.data && metadata.data && nfo.data ? { system: system.data, metadata: metadata.data, nfo: nfo.data } : undefined), [system.data, metadata.data, nfo.data])
  const draft = useDraft<DefaultsDraft>(serverValue)
  const { saving, error: saveError, save: saveDraft } = useDraftSave(draft)
  const bar = <PageBar title={t('web_admin_defaults_title')} parent={{ label: t('web_admin_libraries_title'), to: nav.admin.libraries() }} />

  const gated = pageGate('library-defaults', bar, [system, metadata, nfo], !!serverValue)
  if (gated) return gated

  const v = draft.value
  const changedKeys = new Set(draft.changes.map((c) => `${String(c.path[0])}.${String(c.path[1])}`))
  const changed = (section: keyof DefaultsDraft, k: string) => changedKeys.has(`${section}.${k}`)
  const set = (section: keyof DefaultsDraft, k: string, value: unknown) => draft.set([section, k], value)
  const langOptions = (cultures.data ?? []).filter((c) => c.TwoLetterISOLanguageName).map((c) => ({ value: c.TwoLetterISOLanguageName!, label: c.DisplayName ?? c.TwoLetterISOLanguageName! }))
  const countryOptions = (countries.data ?? []).filter((c) => c.TwoLetterISORegionName).map((c) => ({ value: c.TwoLetterISORegionName!, label: c.DisplayName ?? c.TwoLetterISORegionName! }))
  const withCurrent = (opts: { value: string; label: string }[], current: string | null | undefined) => (current && !opts.some((o) => o.value === current) ? [...opts, { value: current, label: current }] : opts)
  const chapterFields: Field[] = [
    CHAPTER_INTERVAL,
    {
      path: ['system', 'ChapterImageResolution'],
      kind: 'select',
      label: 'web_admin_defaults_resolution',
      choices: RESOLUTIONS.map((r) => ({ value: r, label: r === 'MatchSource' ? t('web_admin_defaults_res_MatchSource') : `${r.slice(1)}p` })),
      fallback: 'MatchSource',
      width: 260,
    },
  ]
  const languageFields: Field[] = [
    { path: ['system', 'PreferredMetadataLanguage'], kind: 'select', label: 'web_admin_defaults_language_label', choices: withCurrent(langOptions, v.system.PreferredMetadataLanguage), fallback: '', width: 260 },
    { path: ['system', 'MetadataCountryCode'], kind: 'select', label: 'web_admin_defaults_country', choices: withCurrent(countryOptions, v.system.MetadataCountryCode), fallback: '', width: 260 },
  ]
  const NAMES: Record<string, string> = {
    ...labelKeys([...DISPLAY_FIELDS, ...chapterFields, ...languageFields, ...NFO_FIELDS], (f) => f.path.join('.')),
    'metadata.UseFileCreationTimeForDateAdded': 'web_admin_defaults_date_added',
    'nfo.UserId': 'web_admin_defaults_nfo_user',
  }
  const names = [...changedKeys].map((k) => (NAMES[k] ? t(NAMES[k]) : k)).map((s) => s.charAt(0).toLocaleLowerCase() + s.slice(1))

  const save = () =>
    saveDraft(async () => {
      const part = (section: keyof DefaultsDraft) => draft.changes.filter((c) => c.path[0] === section).map((c) => ({ path: c.path.slice(1), value: c.value }))
      if (part('system').length) await updateConfig<ServerConfiguration>(serverConfigResource(api), part('system'))
      if (part('metadata').length) await updateConfig<MetadataConfiguration>(namedConfigResource<MetadataConfiguration>(api, 'metadata'), part('metadata'))
      if (part('nfo').length) await updateConfig<XbmcMetadataOptions>(namedConfigResource<XbmcMetadataOptions>(api, 'xbmcmetadata'), part('nfo'))
      await Promise.all([qc.invalidateQueries({ queryKey: serverKeys.config() }), qc.invalidateQueries({ queryKey: adminKey('libraries', 'named') })])
    }, t('web_admin_defaults_saved'))

  return (
    <DashPage name="library-defaults">
      {bar}
      <PanelColumns
        start={
          <>
            <Panel name="display" title={t('web_admin_defaults_display')}>
              <div>
                <FormRow label={t('web_admin_defaults_date_added')} changed={changed('metadata', 'UseFileCreationTimeForDateAdded')} field="UseFileCreationTimeForDateAdded">
                  <Select
                    value={v.metadata.UseFileCreationTimeForDateAdded ? 'created' : 'scanned'}
                    onChange={(x) => set('metadata', 'UseFileCreationTimeForDateAdded', x === 'created')}
                    options={[
                      { value: 'scanned', label: t('web_admin_defaults_date_scanned') },
                      { value: 'created', label: t('web_admin_defaults_date_created') },
                    ]}
                    label={t('web_admin_defaults_date_added')}
                    width={360}
                  />
                </FormRow>
                <FieldRows fields={DISPLAY_FIELDS} draft={draft} />
              </div>
            </Panel>
            <Panel name="chapters" title={t('web_admin_defaults_chapters')}>
              <div>
                <FieldRows fields={chapterFields} draft={draft} />
              </div>
            </Panel>
          </>
        }
        end={
          <>
            <Panel name="language" title={t('web_admin_defaults_language')}>
              <div>
                <FieldRows fields={languageFields} draft={draft} />
                <PanelNote>{t('web_admin_defaults_language_note')}</PanelNote>
              </div>
            </Panel>
            <Panel name="nfo" title={t('web_admin_defaults_nfo')}>
              <div>
                <FormRow label={t('web_admin_defaults_nfo_user')} changed={changed('nfo', 'UserId')} field="nfo-user">
                  <Select
                    value={v.nfo.UserId ?? ''}
                    onChange={(x) => set('nfo', 'UserId', x || null)}
                    options={[{ value: '', label: t('web_admin_defaults_nfo_none') }, ...(users.data ?? []).filter((u) => u.Id).map((u) => ({ value: u.Id!, label: u.Name ?? u.Id! }))]}
                    label={t('web_admin_defaults_nfo_user')}
                    width={260}
                  />
                </FormRow>
                <FieldRows fields={NFO_FIELDS} draft={draft} />
                <PanelNote>{t('web_admin_defaults_nfo_note')}</PanelNote>
              </div>
            </Panel>
          </>
        }
      />
      <SaveBar busy={saving} error={saveError} dirty={draft.dirty} changeCount={changedKeys.size} names={names} onSave={() => void save()} onDiscard={draft.reset} blocker={draft.blocker} />
    </DashPage>
  )
}
