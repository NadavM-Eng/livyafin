// A library's Metadata panel (board P-Library): the metadata fetchers per item type in order, the metadata savers, the refresh interval and where metadata is saved.
import type { LibraryOptionsResultDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { draftPart } from '../api/useDraft'
import { CheckList } from '../../../ui/web/CheckList'
import { FieldRows } from '../ui/FieldRows'
import { FormRow, RowValue } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { ProviderList } from '../ui/ProviderList'
import { Select } from '../../../ui/web/Select'
import { LibraryTypeSelect } from './LibraryTypeSelect'
import { metadataFields, type OptionsDraft } from './libraryFields'
import { fetcherItems, fetchersPatch, firstTypeWith, moveLabels, REFRESH_DAYS, withTypeOptions, type LibraryTypeList } from './libraryOptions'

export function LibraryMetadataPanel({ draft, available, typeList, isMusic }: { draft: OptionsDraft; available: LibraryOptionsResultDto | undefined; typeList: LibraryTypeList; isMusic: boolean }) {
  const { t } = useTranslation()
  const [metaType, setMetaType] = useState<string | null>(null)
  const options = draftPart(draft, 'options')
  const o = options.value
  const mType = metaType ?? firstTypeWith(typeList, 'Metadata')
  return (
    <Panel name="metadata" title={t('web_admin_library_metadata')}>
      <div>
        {mType && (
          <>
            <FormRow label={t('web_admin_library_metadata_for')} changed={options.changed('TypeOptions')} field="metadata-type">
              <LibraryTypeSelect list={typeList} value={mType} onChange={setMetaType} kind="Metadata" label={t('web_admin_library_metadata_for')} />
            </FormRow>
            <ProviderList items={fetcherItems(o, typeList, mType, 'Metadata')} onChange={(items) => options.set('TypeOptions', withTypeOptions(o, mType, fetchersPatch('Metadata', items)))} label={t('web_admin_library_metadata_for')} {...moveLabels(t)} />
          </>
        )}
        <FormRow label={t('web_admin_library_savers')} changed={options.changed('MetadataSavers')} field="MetadataSavers">
          {(available?.MetadataSavers?.length ?? 0) === 0 ? (
            <RowValue>{t('web_admin_library_none_available')}</RowValue>
          ) : (
            <CheckList items={(available?.MetadataSavers ?? []).map((s) => ({ value: s.Name ?? '', label: s.Name ?? '' }))} value={o.MetadataSavers ?? []} onChange={(v) => options.set('MetadataSavers', v)} label={t('web_admin_library_savers')} />
          )}
        </FormRow>
        <FormRow label={t('web_admin_library_refresh_interval')} changed={options.changed('AutomaticRefreshIntervalDays')} field="AutomaticRefreshIntervalDays">
          <Select
            value={String(o.AutomaticRefreshIntervalDays ?? 0)}
            onChange={(v) => options.set('AutomaticRefreshIntervalDays', Number(v))}
            options={[...new Set([...REFRESH_DAYS, o.AutomaticRefreshIntervalDays ?? 0])].map((d) => ({ value: String(d), label: d === 0 ? t('web_admin_library_never') : t('web_admin_library_every_days', { count: d }) }))}
            label={t('web_admin_library_refresh_interval')}
            width={160}
          />
        </FormRow>
        <FieldRows fields={metadataFields(isMusic)} draft={draft} />
      </div>
    </Panel>
  )
}
