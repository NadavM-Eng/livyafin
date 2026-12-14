// Pick a picture of one kind from the image providers (posters, backdrops, logos...) and download it to the title.
import type { ImageType, RemoteImageInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { qk } from '../../api/queryKeys'
import { useApi } from '../../api/session'
import { toast } from '../../app/toast'
import styles from './ItemEdit.module.css'
import { downloadRemoteImage, fetchImageProviders, fetchRemoteImages } from './itemEditApi'
import { SelectField } from './SelectField'
import { useRefreshAfterEdit } from './useItemEdit'
import { SwitchRow } from '../../ui/web/FormRow'
import { WebButton } from '../../ui/web/WebButton'
import { WebDialog } from '../../ui/web/WebDialog'

export function RemoteImagesDialog({ itemId, type, onClose }: { itemId: string; type: ImageType; onClose: () => void }) {
  const { t } = useTranslation()
  const api = useApi()
  const refresh = useRefreshAfterEdit(itemId)
  const [provider, setProvider] = useState('')
  const [allLanguages, setAllLanguages] = useState(false)

  const providers = useQuery({
    queryKey: qk('itemEdit', 'imageProviders', itemId),
    staleTime: 60_000,
    queryFn: ({ signal }) => fetchImageProviders(api, itemId, signal),
  })
  const list = useInfiniteQuery({
    queryKey: qk('itemEdit', 'remoteImages', itemId, type, provider, allLanguages),
    staleTime: 60_000,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => fetchRemoteImages(api, itemId, type, { providerName: provider, startIndex: pageParam, allLanguages }, signal),
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + (p.Images?.length ?? 0), 0)
      return (last.Images?.length ?? 0) > 0 && loaded < (last.TotalRecordCount ?? 0) ? loaded : undefined
    },
  })
  const download = useMutation({
    mutationFn: (img: RemoteImageInfo) => downloadRemoteImage(api, itemId, type, img.Url ?? ''),
    onSuccess: async () => {
      toast(t('web_item_edit_image_downloaded'))
      await refresh()
      onClose()
    },
    onError: () => toast(t('web_item_edit_image_download_failed'), { long: true }),
  })

  const shown = list.data?.pages.flatMap((p) => p.Images ?? []) ?? []
  const options = (providers.data ?? []).filter((p) => p.SupportedImages?.includes(type)).map((p) => ({ value: p.Name ?? '', label: p.Name ?? '' }))
  return (
    <WebDialog open onClose={onClose} title={t('web_item_edit_from_providers')} size="wide">
      <div className={styles.row}>
        <SelectField
          className={styles.grow}
          label={t('web_item_edit_provider')}
          value={provider}
          options={options}
          emptyLabel={t('web_item_edit_all_providers')}
          onChange={(v) => {
            setProvider(v)
          }}
        />
        <SwitchRow
          className={styles.inlineSwitch}
          label={t('web_item_edit_all_languages')}
          checked={allLanguages}
          onChange={(v) => {
            setAllLanguages(v)
          }}
        />
      </div>
      <div className={styles.dialogScroll}>
        {list.isPending && <p className={styles.note}>{t('web_item_edit_loading')}</p>}
        {list.isError && <p className={styles.warn}>{t('web_item_edit_load_failed')}</p>}
        {list.data && shown.length === 0 && <p className={styles.note}>{t('web_item_edit_no_images')}</p>}
        <div className={styles.imageGrid}>
          {shown.map((img, i) => (
            <div key={`${img.Url}-${i}`} className={styles.imageCard}>
              <div className={styles.imageFrame}>
                <img src={img.ThumbnailUrl ?? img.Url ?? ''} alt="" loading="lazy" referrerPolicy="no-referrer" />
              </div>
              <span className={styles.imageMeta}>
                {[img.ProviderName, img.Width && img.Height ? `${img.Width} x ${img.Height}` : '', img.Language].filter(Boolean).join(' · ')}
              </span>
              <WebButton kind="default" disabled={download.isPending} onClick={() => download.mutate(img)}>
                {t('web_item_edit_use_image')}
              </WebButton>
            </div>
          ))}
        </div>
        {list.hasNextPage && (
          <div className={styles.row}>
            <WebButton kind="default" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              {t('web_item_edit_show_more')}
            </WebButton>
          </div>
        )}
      </div>
    </WebDialog>
  )
}
