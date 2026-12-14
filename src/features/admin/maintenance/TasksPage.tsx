// Maintenance › Scheduled tasks (board M-Tasks, revised to a plain table): four tiles, and every task in one sortable table (Task, Category with "From plugin", Last ran, Took, Result) with search, a filter and the Columns menu; a running task shows its progress and Stop, the others Run now; a row opens the task.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { nav } from '../../../app/nav'
import { useScheduledTasks, visibleTasks } from '../api/queries'
import { useStartTask } from '../api/serverActions'
import { StopTaskConfirm } from './StopTaskConfirm'
import { isForbiddenError } from '../shell/gate'
import { AdminForbidden } from '../ui/AdminForbidden'
import { Badge } from '../ui/Badge'
import { ColumnsMenu } from '../ui/ColumnsMenu'
import { DataTable, useDataTable, useSortedRows, type TableColumn } from '../ui/DataTable'
import { LineIcon } from '../../../ui/web/LineIcon'
import { DashPage } from '../ui/PageBar'
import { Panel } from '../ui/Panel'
import { ProgressBar2 } from '../ui/ProgressBar2'
import { Select } from '../../../ui/web/Select'
import { StatTile, StatTiles, TileIcon } from '../ui/StatTile'
import tableCss from '../ui/tableTools.module.css'
import { MaintenanceBar } from './MaintenanceBar'
import styles from './Maintenance.module.css'
import { adminWhen } from '../ui/adminWhen'
import { categoryLabel, progressText, taskRow, tookText, type TaskRow } from './maintenanceModel'
import { useNow } from '../../../lib/useNow'
import { BlockEmpty } from '../ui/BlockStates'
import { blockState } from '../ui/blockState'
import { SearchField } from '../../../ui/web/SearchField'

type Filter = '' | 'running' | 'failed' | 'plugins'

export default function TasksPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const tasks = useScheduledTasks()
  const start = useStartTask()
  const now = useNow(30_000)
  const go = useNavigate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('')
  const [stopping, setStopping] = useState<TaskRow | null>(null)

  const rows = useMemo(() => visibleTasks(tasks.data).map(taskRow), [tasks.data])
  const q = query.trim().toLocaleLowerCase(lang)
  const list = rows.filter(
    (r) =>
      (!q || `${r.name} ${r.category} ${categoryLabel(r.category, t)}`.toLocaleLowerCase(lang).includes(q)) &&
      (filter === '' || (filter === 'running' && r.result === 'running') || (filter === 'failed' && r.result === 'failed') || (filter === 'plugins' && r.fromPlugin)),
  )

  const columns = useMemo((): TableColumn<TaskRow>[] => {
    const result = (r: TaskRow) => (r.result === 'running' ? -1 : r.result === 'failed' ? 0 : r.result === 'never' ? 2 : 1)
    return [
      {
        id: 'task',
        header: t('web_admin_maint_col_task'),
        width: 300,
        sortValue: (r) => r.name,
        cell: (r) => (
          <Link to={nav.admin.task(r.id)} className={styles.taskName} dir="auto" data-tip={r.name} data-tip-when="overflow" data-focusable data-admin-task-link={r.id}>
            {r.name}
          </Link>
        ),
      },
      {
        id: 'category',
        header: t('web_admin_maint_col_category'),
        width: 260,
        sortValue: (r) => r.category,
        cell: (r) => (
          <span className={styles.category}>
            <span dir="auto">{categoryLabel(r.category, t)}</span>
            {r.fromPlugin && <Badge>{t('web_admin_maint_from_plugin')}</Badge>}
          </span>
        ),
      },
      {
        id: 'last',
        header: t('web_admin_maint_col_last'),
        width: 180,
        sortValue: (r) => r.lastRan,
        firstDesc: true,
        cell: (r) => <span className={styles.muted}>{r.lastRan ? adminWhen(r.lastRan, now, lang) : t('web_admin_maint_never')}</span>,
      },
      { id: 'took', header: t('web_admin_maint_col_took'), width: 100, sortValue: (r) => r.took, cell: (r) => <span className={styles.muted}>{r.result === 'running' || r.took == null ? '–' : tookText(r.took, i18n.language)}</span> },
      {
        id: 'result',
        header: t('web_admin_maint_col_result'),
        width: 220,
        sortValue: result,
        cell: (r) =>
          r.result === 'running' ? (
            <span className={styles.running}>
              <ProgressBar2 value={r.percent ?? 0} label={r.name} className={styles.bar} />
              <span className={styles.pct}>{progressText(r, t)}</span>
            </span>
          ) : r.result === 'failed' ? (
            <Badge tone="err">{t('web_admin_maint_failed')}</Badge>
          ) : (
            <span className={styles.muted}>{t(r.result === 'cancelled' ? 'web_admin_maint_cancelled' : r.result === 'never' ? 'web_admin_maint_never' : 'web_admin_maint_completed')}</span>
          ),
      },
      {
        id: 'actions',
        header: '',
        width: 130,
        fixed: true,
        align: 'end',
        cell: (r) =>
          r.result === 'running' ? (
            !r.cancelling && (
              <button type="button" className={tableCss.rowAction} style={{ opacity: 1 }} onClick={() => setStopping(r)} data-focusable data-admin-task-action="stop">
                {t('web_admin_overview_stop')}
              </button>
            )
          ) : (
            <button type="button" className={tableCss.rowAction} onClick={() => start.mutate(r.id)} data-focusable data-admin-task-action="run">
              <LineIcon name="play" />
              {t('web_admin_maint_run_now')}
            </button>
          ),
      },
    ]
  }, [t, now, lang, start])
  const table = useDataTable('tasks', t('web_admin_maint_tab_tasks'), columns, { id: 'category', desc: false })
  const sorted = useSortedRows(table, list)

  if (tasks.isError && isForbiddenError(tasks.error)) return <AdminForbidden />

  const has = !!tasks.data
  const n = (v: number) => (has ? String(v) : '–')
  const pluginTasks = rows.filter((r) => r.fromPlugin)
  const pluginCount = new Set(pluginTasks.map((r) => r.category)).size
  return (
    <DashPage name="tasks">
      <MaintenanceBar />
      <StatTiles label={t('web_admin_maint_tiles')}>
        <StatTile name="tasks" icon={<TileIcon name="time" />} value={n(rows.length)} caption={t('web_admin_maint_tile_tasks')} onClick={() => setFilter('')} pressed={filter === ''} />
        <StatTile name="running" icon={<TileIcon name="refresh" />} value={n(rows.filter((r) => r.result === 'running').length)} caption={t('web_admin_maint_tile_running')} onClick={() => setFilter(filter === 'running' ? '' : 'running')} pressed={filter === 'running'} />
        <StatTile name="failed" problem icon={<TileIcon name="error" />} value={n(rows.filter((r) => r.result === 'failed').length)} caption={t('web_admin_maint_tile_failed')} onClick={() => setFilter(filter === 'failed' ? '' : 'failed')} pressed={filter === 'failed'} />
        <StatTile name="plugins" icon={<TileIcon name="plugin" />} value={n(pluginTasks.length)} caption={t('web_admin_maint_tile_plugins', { count: pluginCount })} onClick={() => setFilter(filter === 'plugins' ? '' : 'plugins')} pressed={filter === 'plugins'} />
      </StatTiles>
      <Panel
        name="tasks"
        title={t('web_admin_maint_tab_tasks')}
        end={
          <div className={tableCss.filters} role="group" aria-label={t('web_admin_maint_filters')}>
            <SearchField value={query} onChange={setQuery} label={t('web_admin_maint_search')} width={220} />
            <Select
              value={filter}
              onChange={(v) => setFilter(v as Filter)}
              options={[
                { value: '', label: t('web_admin_maint_filter_all') },
                { value: 'running', label: t('web_admin_maint_filter_running') },
                { value: 'failed', label: t('web_admin_maint_filter_failed') },
                { value: 'plugins', label: t('web_admin_maint_filter_plugins') },
              ]}
              label={t('web_admin_maint_filter')}
              width={180}
              name="task-filter"
            />
            <ColumnsMenu table={table} />
          </div>
        }
      >
        {blockState(tasks) ?? (list.length === 0 ? (
          <BlockEmpty text={t('web_admin_maint_none_match')} icon="search" />
        ) : (
          <div className={tableCss.tableBlock}>
            <DataTable
              table={table}
              rows={sorted}
              rowKey={(r) => r.id}
              rowProps={(r) => ({
                'data-admin-task': r.id,
                'data-state': r.result,
                onClick: (e) => !(e.target as Element).closest('a, button') && void go(nav.admin.task(r.id)),
              })}
            />
            <div className={tableCss.footer}>
              <span>{t('web_admin_maint_footer', { count: list.length, p1: table.sortColumn?.header ?? '' })}</span>
            </div>
          </div>
        ))}
      </Panel>
      <StopTaskConfirm task={stopping} onClose={() => setStopping(null)} />
    </DashPage>
  )
}
