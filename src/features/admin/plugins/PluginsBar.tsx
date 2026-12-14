// The top bar of Plugins (boards PL-Installed, PL-Catalogue, PL-Repositories): the title and the Installed, Catalogue and Repositories tabs, the page's action at its end.
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { nav } from '../../../app/nav'
import { PageBar } from '../ui/PageBar'
import { PageTabs } from '../ui/PageTabs'

export function PluginsBar({ end }: { end?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <PageBar title={t('web_admin_shell_subject_plugins')} end={end}>
      <PageTabs
        label={t('web_admin_plugins_tabs')}
        tabs={[
          { to: nav.admin.plugins(), end: true, label: t('web_admin_plugins_tab_installed'), marker: 'installed' },
          { to: nav.admin.pluginCatalog(), label: t('web_admin_plugins_tab_catalogue'), marker: 'catalogue' },
          { to: nav.admin.pluginRepositories(), label: t('web_admin_plugins_tab_repositories'), marker: 'repositories' },
        ]}
      />
    </PageBar>
  )
}
