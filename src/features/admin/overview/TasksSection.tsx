// The Overview's "Running tasks" panel, shown only while a task runs: each running task on one line (name · category, bar, percent) with a Stop button that asks first.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { nav } from '../../../app/nav'
import { useScheduledTasks } from '../api/queries'
import { StopTaskConfirm } from '../maintenance/StopTaskConfirm'
import { categoryLabel } from '../maintenance/maintenanceModel'
import { WebButton } from '../../../ui/web/WebButton'
import { ProgressBar2 } from '../ui/ProgressBar2'
import dash from './Dash.module.css'
import styles from './Overview.module.css'
import { Panel } from '../ui/Panel'
import { runningTasks, type TaskRow } from '../maintenance/maintenanceModel'

export function TasksSection({ span }: { span: 6 | 12 }) {
  const { t } = useTranslation()
  const query = useScheduledTasks()
  const rows = useMemo(() => runningTasks(query.data), [query.data])
  const [stopping, setStopping] = useState<TaskRow | null>(null)
  const all = nav.admin.tasks()

  return (
    <Panel
      name="tasks"
      span={span}
      title={t('web_admin_overview_tasks')}
      end={
        <WebButton kind="text" to={all} className={dash.headLink}>
          {t('web_admin_overview_tasks_all')}
        </WebButton>
      }
    >
      <ul className={styles.list}>
          {rows.map((task) => {
            const note = task.cancelling
              ? t('web_admin_overview_task_cancelling')
              : (categoryLabel(task.category, t) || (task.percent == null ? t('web_admin_overview_task_waiting') : null))
            return (
              <li key={task.id} className={styles.task} data-admin-task={task.id} data-admin-row>
                <span className={styles.taskName} dir="auto" data-tip={note ? `${task.name} · ${note}` : task.name}>
                  <span className={styles.primary} dir="auto">
                    {task.name}
                  </span>
                  {note && <span className={`${styles.secondary} ${styles.muted}`}> · {note}</span>}
                </span>
                <ProgressBar2
                  value={task.percent ?? 0}
                  label={t('web_admin_overview_task_progress', { p1: task.name })}
                  className={styles.taskBar}
                />
                <span className={styles.pct}>{task.percent == null ? '' : `${Math.round(task.percent)}%`}</span>
                <WebButton
                  kind="text"
                  label={t('web_admin_overview_stop_task_label', { p1: task.name })}
                  disabled={task.cancelling}
                  onClick={() => setStopping(task)}
                  className={styles.stop}
                  data-admin-stop-task
                >
                  {t('web_admin_overview_stop')}
                </WebButton>
              </li>
            )
          })}
      </ul>
      <StopTaskConfirm task={stopping} onClose={() => setStopping(null)} />
    </Panel>
  )
}
