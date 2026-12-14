// A library's Extraction panel (board P-Library): chapter pictures and trickplay (not for music), and the media segment providers in order.
import type { LibraryOptionsResultDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useTranslation } from 'react-i18next'
import { draftPart } from '../api/useDraft'
import { FieldRows } from '../ui/FieldRows'
import { FormRow } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { ProviderList } from '../ui/ProviderList'
import { EXTRACTION_FIELDS, type OptionsDraft } from './libraryFields'
import { listProviders, moveLabels } from './libraryOptions'

export function LibraryExtractionPanel({ draft, available, isMusic }: { draft: OptionsDraft; available: LibraryOptionsResultDto | undefined; isMusic: boolean }) {
  const { t } = useTranslation()
  const options = draftPart(draft, 'options')
  const o = options.value
  return (
    <Panel name="extraction" title={t('web_admin_library_extraction')}>
      <div>
        {!isMusic && <FieldRows fields={EXTRACTION_FIELDS} draft={draft} />}
        {(available?.MediaSegmentProviders?.length ?? 0) > 0 && (
          <>
            <FormRow label={t('web_admin_library_segments')} changed={options.changed('MediaSegmentProviderOrder') || options.changed('DisabledMediaSegmentProviders')} field="segments" />
            <ProviderList
              items={listProviders(available?.MediaSegmentProviders, o.MediaSegmentProviderOrder, o.DisabledMediaSegmentProviders)}
              onChange={(items) => {
                options.set('MediaSegmentProviderOrder', items.map((x) => x.name))
                options.set('DisabledMediaSegmentProviders', items.filter((x) => !x.on).map((x) => x.name))
              }}
              label={t('web_admin_library_segments')}
              {...moveLabels(t)}
            />
          </>
        )}
      </div>
    </Panel>
  )
}
