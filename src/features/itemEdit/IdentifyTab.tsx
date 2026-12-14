// The Identify tab: search the metadata providers by name, year or provider id, pick a match and apply it (overwrites the title's metadata, so it asks first; a Shoko title says what that means, a locked title is refused).
import type { BaseItemDto, RemoteSearchResult } from '@jellyfin/sdk/lib/generated-client/models'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useApi } from '../../api/session'
import { toast } from '../../app/toast'
import { Field } from '../../ui/web/Field'
import styles from './ItemEdit.module.css'
import { applyIdentify, searchRemote } from './itemEditApi'
import { identifyKindOf } from '../common/itemKinds'
import { isShokoTitle } from '../common/shoko'
import { useShokoGuard } from '../common/useShokoGuard'
import { itemTitleOf } from './itemTitle'
import { useExternalIds, useRefreshAfterEdit } from './useItemEdit'
import { SwitchRow } from '../../ui/web/FormRow'
import { WebButton } from '../../ui/web/WebButton'
import { Confirm } from '../../ui/web/Confirm'
import { TextInput } from '../../ui/web/TextInput'

export function IdentifyTab({ item }: { item: BaseItemDto }) {
  const { t } = useTranslation()
  const api = useApi()
  const id = item.Id ?? ''
  const kind = identifyKindOf(item.Type)
  const ids = useExternalIds(id, kind != null)
  const refresh = useRefreshAfterEdit(id)
  const [name, setName] = useState(item.Name ?? '')
  const [year, setYear] = useState(item.ProductionYear != null ? String(item.ProductionYear) : '')
  const [providerIds, setProviderIds] = useState<Record<string, string>>(() => ({ ...(item.ProviderIds ?? {}) }) as Record<string, string>)
  const [replaceImages, setReplaceImages] = useState(false)
  const [picked, setPicked] = useState<RemoteSearchResult | null>(null)
  const shoko = isShokoTitle(item)
  const guard = useShokoGuard()

  const search = useMutation({
    mutationFn: () => {
      const y = Number.parseInt(year, 10)
      const clean = Object.fromEntries(Object.entries(providerIds).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, v.trim()]))
      return searchRemote(api, id, kind!, { name: name.trim(), year: Number.isFinite(y) ? y : undefined, providerIds: clean })
    },
    onError: () => toast(t('web_item_edit_search_failed'), { long: true }),
  })
  const apply = useMutation({
    mutationFn: (r: RemoteSearchResult) => applyIdentify(api, id, r, replaceImages),
    onSuccess: async () => {
      toast(t('web_item_edit_identified'))
      search.reset()
      await refresh()
    },
    onError: () => toast(t('web_item_edit_identify_failed'), { long: true }),
  })

  if (kind == null) {
    return (
      <section className={styles.section}>
        <p className={styles.note}>{t('web_item_edit_identify_unavailable')}</p>
      </section>
    )
  }
  // Jellyfin 12's web client refuses Identify on a locked title: it would wipe the ids and nothing refreshes a locked title
  if (item.LockData) {
    return (
      <section className={styles.section}>
        <p className={styles.note}>{t('web_identify_locked')}</p>
      </section>
    )
  }
  const results = search.data
  return (
    <>
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{t('web_item_edit_identify')}</h2>
        <p className={styles.note}>{t('web_item_edit_identify_help')}</p>
        <div className={styles.fields}>
          <Field label={t('web_item_edit_name')}>
            <TextInput label={t('web_item_edit_name')} value={name} onChange={setName} onSubmit={() => search.mutate()} width="full" />
          </Field>
          <Field label={t('web_item_edit_year')}>
            <TextInput label={t('web_item_edit_year')} type="number" inputMode="numeric" value={year} onChange={setYear} onSubmit={() => search.mutate()} width="full" />
          </Field>
          {(ids.data ?? []).map((e) => (
            <Field key={e.Key} label={e.Name ?? e.Key ?? ''}>
              <TextInput
                label={e.Name ?? e.Key ?? ''}
                dir="ltr"
                spellCheck={false}
                value={providerIds[e.Key ?? ''] ?? ''}
                onChange={(v) => setProviderIds({ ...providerIds, [e.Key ?? '']: v })}
                onSubmit={() => search.mutate()}
                width="full"
              />
            </Field>
          ))}
        </div>
        <SwitchRow label={t('web_item_edit_replace_images')} checked={replaceImages} onChange={setReplaceImages} />
        <div className={styles.row}>
          <WebButton kind="default" disabled={search.isPending || apply.isPending} onClick={() => search.mutate()}>
            {t(search.isPending ? 'web_item_edit_searching' : 'web_item_edit_search')}
          </WebButton>
        </div>
      </section>
      {results && (
        <section className={styles.section} aria-live="polite">
          <h2 className={styles.sectionTitle}>{t('web_item_edit_results')}</h2>
          {results.length === 0 && <p className={styles.note}>{t('web_item_edit_no_results')}</p>}
          <div className={styles.results}>
            {results.map((r, i) => (
              <div key={`${r.SearchProviderName}-${r.Name}-${r.ProductionYear}-${i}`} className={styles.result}>
                {r.ImageUrl && <img className={styles.thumb} src={r.ImageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                <div className={styles.resultBody}>
                  <span className={styles.resultTitle} dir="auto">
                    {r.Name}
                    {r.ProductionYear ? ` (${r.ProductionYear})` : ''}
                  </span>
                  {r.SearchProviderName && <span className={styles.imageMeta}>{r.SearchProviderName}</span>}
                  {r.Overview && (
                    <span className={styles.resultText} dir="auto">
                      {r.Overview}
                    </span>
                  )}
                </div>
                <WebButton kind="default" disabled={apply.isPending || guard.checking} onClick={() => setPicked(r)}>
                  {t('web_item_edit_pick')}
                </WebButton>
              </div>
            ))}
          </div>
        </section>
      )}
      <Confirm
        open={picked != null}
        title={shoko ? t('web_shoko_identify_title', { p1: itemTitleOf(item) }) : t('web_item_edit_apply_title')}
        body={shoko ? t('web_shoko_identify_body') : t(replaceImages ? 'web_item_edit_apply_body_images' : 'web_item_edit_apply_body', { p1: itemTitleOf(item), p2: picked?.Name ?? '' })}
        cancelLabel={t('cancel')}
        confirmLabel={shoko ? t('web_shoko_identify_go') : t('web_item_edit_apply')}
        tone="danger"
        onCancel={() => setPicked(null)}
        onConfirm={() => {
          const r = picked
          setPicked(null)
          if (r) void guard.guard(shoko, () => apply.mutate(r))
        }}
      />
      {guard.element}
    </>
  )
}
