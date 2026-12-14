// The item-type drop-down of a library's metadata and picture fetchers: only the types that have fetchers of that kind.
import { useTranslation } from 'react-i18next'
import { Select } from '../../../ui/web/Select'
import type { FetcherKind, LibraryTypeList } from './libraryOptions'

export function LibraryTypeSelect({ list, value, onChange, kind, label }: { list: LibraryTypeList; value: string; onChange: (v: string) => void; kind: FetcherKind; label: string }) {
  const { t } = useTranslation()
  return (
    <Select
      value={value}
      onChange={onChange}
      options={list.filter((x) => ((kind === 'Metadata' ? x.MetadataFetchers : x.ImageFetchers)?.length ?? 0) > 0).map((x) => ({ value: x.Type!, label: t(`web_admin_library_type_${x.Type}`, { defaultValue: x.Type! }) }))}
      label={label}
      width={160}
    />
  )
}
