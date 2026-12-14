// The Server page's General panel (board P-Server): server name, display language, Quick Connect, and the scan and picture-encoding limits ("Auto" when empty).
import type { ServerConfiguration } from '@jellyfin/sdk/lib/generated-client/models'
import { useTranslation } from 'react-i18next'
import { useLanguages } from '../api/server'
import type { DraftEdits } from '../api/useDraft'
import { FieldRows } from '../ui/FieldRows'
import type { Field } from '../ui/fieldList'
import { Panel } from '../ui/Panel'

/** `serverName`: the name the server reports, shown as the placeholder of an empty name. */
export function ServerGeneralPanel({ draft, serverName }: { draft: DraftEdits<{ config: ServerConfiguration }>; serverName: string | undefined }) {
  const { t } = useTranslation()
  const languages = useLanguages()
  const culture = draft.value.config.UICulture
  const langOptions = [...(languages.data ?? []).map((l) => ({ value: l.Value ?? '', label: l.Name ?? l.Value ?? '' }))]
  if (culture && !langOptions.some((o) => o.value === culture)) langOptions.push({ value: culture, label: culture })
  const auto = { kind: 'number', help: 'web_admin_server_auto_help', min: 0, max: 64, placeholder: t('web_admin_server_auto') } as const
  const fields: Field[] = [
    { path: ['config', 'ServerName'], kind: 'text', label: 'web_admin_server_name', width: 240, maxLength: 64, placeholder: serverName },
    { path: ['config', 'UICulture'], kind: 'select', label: 'web_admin_server_language', choices: langOptions, fallback: '', width: 260 },
    { path: ['config', 'QuickConnectAvailable'], kind: 'switch', label: 'web_admin_server_quick_connect' },
    { path: ['config', 'LibraryScanFanoutConcurrency'], label: 'web_admin_server_scan_fanout', ...auto },
    { path: ['config', 'ParallelImageEncodingLimit'], label: 'web_admin_server_image_encoding', ...auto },
  ]
  return (
    <Panel name="general" title={t('web_admin_server_general')}>
      <div>
        <FieldRows fields={fields} draft={draft} />
      </div>
    </Panel>
  )
}
