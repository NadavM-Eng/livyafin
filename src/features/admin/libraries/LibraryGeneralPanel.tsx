// A library's General panel (board P-Library): content type, name with Rename, on/off, metadata language and country, and the switches its content type has.
import { useTranslation } from 'react-i18next'
import { useCountries, useCultures } from '../api/libraries'
import { FieldRows } from '../ui/FieldRows'
import { FormRow, RowAction, RowValue } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { typeKey } from './librariesModel'
import { generalFields, type OptionsDraft } from './libraryFields'

export function LibraryGeneralPanel({ draft, type, name, onRename, renameDisabled }: { draft: OptionsDraft; type: string | null; name: string; onRename: () => void; renameDisabled: boolean }) {
  const { t } = useTranslation()
  const cultures = useCultures()
  const countries = useCountries()
  const langOptions = [
    { value: '', label: t('web_admin_library_server_default') },
    ...(cultures.data ?? []).filter((cu) => cu.TwoLetterISOLanguageName).map((cu) => ({ value: cu.TwoLetterISOLanguageName!, label: cu.DisplayName ?? cu.TwoLetterISOLanguageName! })),
  ]
  const countryOptions = [
    { value: '', label: t('web_admin_library_server_default') },
    ...(countries.data ?? []).filter((co) => co.TwoLetterISORegionName).map((co) => ({ value: co.TwoLetterISORegionName!, label: co.DisplayName ?? co.TwoLetterISORegionName! })),
  ]
  return (
    <Panel name="general" title={t('web_admin_library_general')}>
      <div>
        <FormRow label={t('web_admin_library_content_type')}>
          <RowValue>{t('web_admin_library_set_when_added', { p1: t(typeKey(type)) })}</RowValue>
        </FormRow>
        <FormRow label={t('web_admin_library_display_name')} field="name">
          <RowValue>{name}</RowValue>
          <RowAction onClick={onRename} disabled={renameDisabled} name="rename">
            {t('web_admin_library_rename')}
          </RowAction>
        </FormRow>
        <FieldRows fields={generalFields(type, langOptions, countryOptions)} draft={draft} />
      </div>
    </Panel>
  )
}
