// The top bar of Devices and activity: the title, the Activity and Devices tabs (two addresses, one subject), and the page's own action at its end.
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { nav } from '../../../app/nav'
import { PageBar } from '../ui/PageBar'
import { PageTabs } from '../ui/PageTabs'

export function DevicesBar({ end, children }: { end?: ReactNode; children?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <PageBar title={t('web_admin_shell_subject_devices')} end={end}>
      <PageTabs
        label={t('web_admin_devices_tabs')}
        tabs={[
          { to: nav.admin.activity(), label: t('web_admin_devices_tab_activity'), marker: 'activity' },
          { to: nav.admin.devices(), end: true, label: t('web_admin_devices_tab_devices'), marker: 'devices' },
        ]}
      />
      {children}
    </PageBar>
  )
}
