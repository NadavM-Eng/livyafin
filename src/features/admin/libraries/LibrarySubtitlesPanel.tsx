// A library's Subtitles panel (board P-Library): download languages (the common four plus any chosen), the subtitle fetchers in order, matching rules, embedded subtitles and where they are saved.
import type { LibraryOptionsResultDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useTranslation } from 'react-i18next'
import { draftPart } from '../api/useDraft'
import { CheckList } from '../../../ui/web/CheckList'
import { FieldRows } from '../ui/FieldRows'
import { FormRow, RowValue } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { ProviderList } from '../ui/ProviderList'
import { Select } from '../../../ui/web/Select'
import { useLanguageName, useLanguageOptions } from '../settingsDefaults/useLanguageName'
import styles from './Library.module.css'
import { SUBTITLE_FIELDS, type OptionsDraft } from './libraryFields'
import { COMMON_LANGUAGES, listProviders, moveLabels } from './libraryOptions'

export function LibrarySubtitlesPanel({ draft, available }: { draft: OptionsDraft; available: LibraryOptionsResultDto | undefined }) {
  const { t } = useTranslation()
  const languageName = useLanguageName()
  const languages = useLanguageOptions()
  const options = draftPart(draft, 'options')
  const o = options.value
  const chosenLangs = o.SubtitleDownloadLanguages ?? []
  const shownLangs = [...new Set([...COMMON_LANGUAGES, ...chosenLangs])]
  return (
    <Panel name="subtitles" title={t('web_admin_library_subtitles')}>
      <div>
        <FormRow label={t('web_admin_library_subtitle_languages')} changed={options.changed('SubtitleDownloadLanguages')} field="SubtitleDownloadLanguages" />
        <div className={styles.langs}>
          <CheckList items={shownLangs.map((code) => ({ value: code, label: languageName(code) }))} value={chosenLangs} onChange={(v) => options.set('SubtitleDownloadLanguages', v)} label={t('web_admin_library_subtitle_languages')} />
          <Select
            value=""
            onChange={(v) => v && options.set('SubtitleDownloadLanguages', [...new Set([...chosenLangs, v])])}
            options={[{ value: '', label: `+ ${t('web_admin_library_choose_languages')}` }, ...languages.filter((l) => !shownLangs.includes(l.value))]}
            label={t('web_admin_library_choose_languages')}
            width={160}
          />
        </div>
        {(available?.SubtitleFetchers?.length ?? 0) > 0 ? (
          <>
            <FormRow label={t('web_admin_library_subtitle_fetchers')} changed={options.changed('SubtitleFetcherOrder') || options.changed('DisabledSubtitleFetchers')} field="subtitle-fetchers" />
            <ProviderList
              items={listProviders(available?.SubtitleFetchers, o.SubtitleFetcherOrder, o.DisabledSubtitleFetchers)}
              onChange={(items) => {
                options.set('SubtitleFetcherOrder', items.map((x) => x.name))
                options.set('DisabledSubtitleFetchers', items.filter((x) => !x.on).map((x) => x.name))
              }}
              label={t('web_admin_library_subtitle_fetchers')}
              {...moveLabels(t)}
            />
          </>
        ) : (
          <FormRow label={t('web_admin_library_subtitle_fetchers')}>
            <RowValue>{t('web_admin_library_none_available')}</RowValue>
          </FormRow>
        )}
        <FieldRows fields={SUBTITLE_FIELDS} draft={draft} />
      </div>
    </Panel>
  )
}
