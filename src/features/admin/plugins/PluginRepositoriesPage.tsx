// Plugins › Repositories (board PL-Repositories): the warning that plugins run with full access, the repositories as a table (name with Official or Third party, address, how many plugins it offers, on or off, Remove), Add repository; changes wait for the Save bar (the server takes the whole list).
import form from '../../../ui/web/DialogForm.module.css'
import { FieldError } from '../../../ui/web/FieldError'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import type { RepositoryInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePackages, useRepositories, useSetRepositories } from '../api/plugins'
import { describeAdminError } from '../api/useAdminMutation'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { WebDialog } from '../../../ui/web/WebDialog'
import { Badge } from '../ui/Badge'
import { DataTable, useDataTable, type TableColumn } from '../ui/DataTable'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { DashPage } from '../ui/PageBar'
import { Panel } from '../ui/Panel'
import { SaveBar } from '../ui/SaveBar'
import { TextInput } from '../../../ui/web/TextInput'
import tableCss from '../ui/tableTools.module.css'
import { PluginsBar } from './PluginsBar'
import styles from './Plugins.module.css'
import { isInsecure, isThirdParty } from './pluginsModel'
import { BlockEmpty } from '../ui/BlockStates'
import { blockState } from '../ui/blockState'
import { Switch } from '../../../ui/inputs/Switch'

const same = (a: readonly RepositoryInfo[], b: readonly RepositoryInfo[]) => JSON.stringify(a) === JSON.stringify(b)

export default function PluginRepositoriesPage() {
  const { t } = useTranslation()
  const repos = useRepositories()
  const packages = usePackages()
  const setRepos = useSetRepositories()
  const [draft, setDraft] = useState<RepositoryInfo[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<RepositoryInfo | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const list = draft ?? repos.data ?? []
  const dirty = draft != null && repos.data != null && !same(draft, repos.data)

  const offers = (url: string | null | undefined) => (packages.data ?? []).filter((p) => p.versions?.some((v) => v.repositoryUrl === url)).length
  const change = (next: RepositoryInfo[]) => setDraft(next)
  const columns: TableColumn<RepositoryInfo>[] = [
    {
      id: 'name',
      header: t('web_admin_plugins_repo_name'),
      width: 300,
      cell: (r) => (
        <span className={styles.badges}>
          <span className={styles.strongText} dir="auto">
            {r.Name}
          </span>
          {isThirdParty(r.Url) ? <Badge tone="warn">{t('web_admin_plugins_third_party')}</Badge> : <Badge tone="pri">{t('web_admin_plugins_official')}</Badge>}
          {isInsecure(r.Url) && <Badge tone="err">{t('web_admin_plugins_not_secure')}</Badge>}
        </span>
      ),
    },
    {
      id: 'address',
      header: t('web_admin_plugins_repo_address'),
      width: 520,
      cell: (r) => (
        <span className={styles.monoCell} dir="ltr" data-tip={r.Url ?? ''} data-tip-when="overflow">
          {r.Url}
        </span>
      ),
    },
    { id: 'offers', header: t('web_admin_plugins_repo_offers'), width: 130, cell: (r) => <span className={styles.muted}>{packages.data ? t('web_admin_plugins_repo_count', { count: offers(r.Url) }) : '…'}</span> },
    {
      id: 'on',
      header: t('web_admin_plugins_repo_on'),
      width: 90,
      cell: (r) => <Switch checked={r.Enabled !== false} onChange={(v) => change(list.map((x) => (x === r ? { ...x, Enabled: v } : x)))} label={t('web_admin_plugins_repo_on_for', { p1: r.Name ?? '' })} />,
    },
    {
      id: 'actions',
      header: '',
      width: 120,
      fixed: true,
      align: 'end',
      cell: (r) => (
        <span className={tableCss.rowActions}>
          <button type="button" className={`${tableCss.rowAction} ${tableCss.danger}`} onClick={() => setRemoving(r)} data-focusable data-admin-repo-action="remove">
            {t('web_admin_plugins_remove')}
          </button>
        </span>
      ),
    },
  ]
  const table = useDataTable('repositories', t('web_admin_plugins_repositories'), columns, { id: 'name', desc: false })

  const save = () => {
    if (!draft) return
    setSaveError(null)
    setRepos.mutate(draft, {
      onSuccess: () => {
        setDraft(null)
        notice(t('web_admin_plugins_repos_saved'))
      },
      onError: (e) => setSaveError(describeAdminError(e)),
    })
  }
  const changedNames = draft && repos.data ? draft.filter((r) => !repos.data.some((o) => same([o], [r]))).map((r) => r.Name ?? '').concat(repos.data.filter((o) => !draft.some((r) => r.Url === o.Url)).map((o) => t('web_admin_plugins_repo_removed_name', { p1: o.Name ?? '' }))) : []

  return (
    <DashPage name="plugin-repositories">
      <PluginsBar />
      <div className={styles.warnBanner} role="note">
        <LineIcon name="warn" size={20} />
        <span>
          <strong>{t('web_admin_plugins_repos_warn_title')}</strong>
          <span>{t('web_admin_plugins_repos_warn')}</span>
        </span>
      </div>
      <Panel
        name="repositories"
        title={t('web_admin_plugins_repositories')}
        end={
          <WebButton kind="text" onClick={() => setAdding(true)} data-admin-action="add-repository">
            <LineIcon name="plus" />
            {t('web_admin_plugins_add_repo')}
          </WebButton>
        }
      >
        {blockState(repos) ?? (list.length === 0 ? (
          <BlockEmpty text={t('web_admin_plugins_no_repos')} />
        ) : (
          <div className={tableCss.tableBlock}>
            <DataTable table={table} rows={list} rowKey={(r) => r.Url ?? r.Name ?? ''} rowProps={(r) => ({ 'data-admin-repo': r.Url ?? '' })} />
          </div>
        ))}
      </Panel>
      <SaveBar busy={setRepos.isPending} error={saveError} dirty={dirty} changeCount={changedNames.length} names={changedNames} onSave={save} onDiscard={() => setDraft(null)} />
      <AddRepositoryDialog open={adding} onClose={() => setAdding(false)} taken={list.map((r) => r.Url ?? '')} onAdd={(r) => (change([...list, r]), setAdding(false))} />
      <Confirm
        open={removing != null}
        tone="danger"
        title={t('web_admin_plugins_remove_repo_title', { p1: removing?.Name ?? '' })}
        body={t('web_admin_plugins_remove_repo_body')}
        confirmLabel={t('web_admin_plugins_remove_repo')}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) change(list.filter((r) => r !== removing))
          setRemoving(null)
        }}
      />
    </DashPage>
  )
}

function AddRepositoryDialog({ open, taken, onClose, onAdd }: { open: boolean; taken: readonly string[]; onClose: () => void; onAdd: (r: RepositoryInfo) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_plugins_add_repo_title')} size="form">
      {open && <AddRepositoryForm taken={taken} onClose={onClose} onAdd={onAdd} />}
    </WebDialog>
  )
}

function AddRepositoryForm({ taken, onClose, onAdd }: { taken: readonly string[]; onClose: () => void; onAdd: (r: RepositoryInfo) => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  // https only: a plain-http manifest can be swapped by anyone on the way (security review LOW-4)
  const valid = /^https:\/\/[^\s/]+\/\S*$/i.test(url.trim())
  const dup = taken.includes(url.trim())
  const error = url.trim() === '' ? null : isInsecure(url) ? t('web_admin_plugins_repo_http') : !valid ? t('web_admin_plugins_repo_bad_url') : dup ? t('web_admin_plugins_repo_dup') : null
  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim() && valid && !dup) onAdd({ Name: name.trim(), Url: url.trim(), Enabled: true })
      }}
      data-admin-add-repo
    >
      <label className={form.field}>
        <span className={form.label}>{t('web_admin_plugins_repo_name')}</span>
        <TextInput value={name} onChange={setName} label={t('web_admin_plugins_repo_name')} width="full" autoFocus name="repo-name" />
      </label>
      <label className={form.field}>
        <span className={form.label}>{t('web_admin_plugins_repo_manifest')}</span>
        <TextInput value={url} onChange={setUrl} label={t('web_admin_plugins_repo_manifest')} width="full" mono invalid={!!error} placeholder="https://…/manifest.json" name="repo-url" />
        {error ? <FieldError>{error}</FieldError> : null}
      </label>
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" type="submit" disabled={!name.trim() || !valid || dup} data-admin-add-repo-go>
          {t('web_admin_plugins_add_repo')}
        </WebButton>
      </DialogButtons>
    </form>
  )
}
