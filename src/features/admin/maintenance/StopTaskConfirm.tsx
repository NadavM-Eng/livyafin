// "Stop this task?" for a running task, in the task list, on the task's page and on the Overview: Maintenance's words with how far it got, and no red (owner, d25).
import { useTranslation } from 'react-i18next'
import { useStopTask } from '../api/serverActions'
import { Confirm } from '../../../ui/web/Confirm'

export function StopTaskConfirm({ task, onClose }: { task: { id: string; name: string; percent: number | null } | null; onClose: () => void }) {
  const { t } = useTranslation()
  const stop = useStopTask()
  return (
    <Confirm
      open={task != null}
      title={t('web_admin_overview_stop_title')}
      body={task ? t('web_admin_maint_stop_body', { p1: task.name, p2: task.percent != null ? Math.round(task.percent) : 0 }) : null}
      confirmLabel={t('web_admin_overview_stop_confirm')}
      onCancel={onClose}
      onConfirm={() => {
        if (task) stop.mutate(task.id)
        onClose()
      }}
    />
  )
}
