// A library's Images panel (board P-Library): the picture fetchers per item type in order, and how many backdrops and screenshots to keep, at what smallest width.
import type { LibraryOptions } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DraftPart } from '../api/useDraft'
import { FormRow } from '../../../ui/web/FormRow'
import { NumberField } from '../../../ui/web/NumberField'
import { Panel } from '../ui/Panel'
import { ProviderList } from '../ui/ProviderList'
import { LibraryTypeSelect } from './LibraryTypeSelect'
import { fetcherItems, fetchersPatch, imageOption, imageOptionsPatch, moveLabels, supportsImage, withTypeOptions, type LibraryTypeList } from './libraryOptions'

/** `firstType`: the item type the panel opens on (the page shows the panel only when there is one). */
export function LibraryImagesPanel({ options, typeList, firstType }: { options: DraftPart<LibraryOptions>; typeList: LibraryTypeList; firstType: string }) {
  const { t } = useTranslation()
  const [imageType, setImageType] = useState<string | null>(null)
  const o = options.value
  const iType = imageType ?? firstType
  const setPatch = (patch: Parameters<typeof withTypeOptions>[2]) => options.set('TypeOptions', withTypeOptions(o, iType, patch))
  return (
    <Panel name="images" title={t('web_admin_library_images')}>
      <div>
        <FormRow label={t('web_admin_library_images_for')} field="image-type">
          <LibraryTypeSelect list={typeList} value={iType} onChange={setImageType} kind="Image" label={t('web_admin_library_images_for')} />
        </FormRow>
        <ProviderList items={fetcherItems(o, typeList, iType, 'Image')} onChange={(items) => setPatch(fetchersPatch('Image', items))} label={t('web_admin_library_images_for')} {...moveLabels(t)} />
        {supportsImage(typeList, iType, 'Backdrop') && (
          <>
            <FormRow label={t('web_admin_library_backdrops')} field="backdrop-limit">
              <NumberField value={imageOption(o, typeList, iType, 'Backdrop')?.Limit ?? 0} onChange={(n) => setPatch(imageOptionsPatch(o, typeList, iType, 'Backdrop', { Limit: n ?? 0 }))} label={t('web_admin_library_backdrops')} min={0} max={20} integer width={160} />
            </FormRow>
            <FormRow label={t('web_admin_library_backdrop_width')} field="backdrop-width">
              <NumberField value={imageOption(o, typeList, iType, 'Backdrop')?.MinWidth ?? 0} onChange={(n) => setPatch(imageOptionsPatch(o, typeList, iType, 'Backdrop', { MinWidth: n ?? 0 }))} label={t('web_admin_library_backdrop_width')} min={0} max={8000} integer width={160} unit={t('web_admin_library_px')} />
            </FormRow>
          </>
        )}
        {supportsImage(typeList, iType, 'Screenshot') && (
          <FormRow label={t('web_admin_library_screenshots')} field="screenshot-limit">
            <NumberField value={imageOption(o, typeList, iType, 'Screenshot')?.Limit ?? 0} onChange={(n) => setPatch(imageOptionsPatch(o, typeList, iType, 'Screenshot', { Limit: n ?? 0 }))} label={t('web_admin_library_screenshots')} min={0} max={20} integer width={160} />
          </FormRow>
        )}
      </div>
    </Panel>
  )
}
