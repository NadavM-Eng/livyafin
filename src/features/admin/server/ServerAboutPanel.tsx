// The Server page's About panel (board P-Server): the Jellyfin version, this app's version, and the server's operating system.
import type { SystemInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { useTranslation } from 'react-i18next'
import { APP_NAME } from '../../../lib/buildInfo'
import { FormRow } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'

export function ServerAboutPanel({ info }: { info: SystemInfo | undefined }) {
  const { t } = useTranslation()
  return (
    <Panel name="about" title={t('web_admin_server_about')}>
      <div>
        <FormRow label={t('web_admin_server_jellyfin')}>
          <span dir="ltr">{info?.Version ?? '–'}</span>
        </FormRow>
        <FormRow label={APP_NAME}>
          <span dir="ltr">{__APP_VERSION__}</span>
        </FormRow>
        <FormRow label={t('web_admin_server_os')}>
          <span dir="ltr">{[info?.OperatingSystemDisplayName ?? info?.OperatingSystem, info?.SystemArchitecture].filter(Boolean).join(' · ') || '–'}</span>
        </FormRow>
      </div>
    </Panel>
  )
}
