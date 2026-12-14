// The top bar of Maintenance (boards M-Tasks, M-Backups, M-Logs): the title and the Scheduled tasks, Backups and Logs tabs (three addresses, one subject), the page's action at its end.
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { nav } from '../../../app/nav'
import { PageBar } from '../ui/PageBar'
import { PageTabs } from '../ui/PageTabs'

export function MaintenanceBar({ end }: { end?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <PageBar title={t('web_admin_shell_subject_maintenance')} end={end}>
      <PageTabs
        label={t('web_admin_maint_tabs')}
        tabs={[
          { to: nav.admin.tasks(), label: t('web_admin_maint_tab_tasks'), marker: 'tasks' },
          { to: nav.admin.backups(), label: t('web_admin_maint_tab_backups'), marker: 'backups' },
          { to: nav.admin.logs(), end: true, label: t('web_admin_maint_tab_logs'), marker: 'logs' },
        ]}
      />
    </PageBar>
  )
}

