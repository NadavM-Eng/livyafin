// Add or edit a task's trigger (board M-Trigger): how it runs (every day, every week, on an interval, when the server starts), the day and time or the interval in our own fields, and an optional time after which the task is stopped.
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import type { TaskTriggerInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import { NumberField } from '../../../ui/web/NumberField'
import { Select } from '../../../ui/web/Select'
import { TimeField } from '../../../ui/web/TimeField'
import { DAYS, fromDraft, INTERVAL_HOURS, type TriggerDraft, type TriggerKind, type WeekDay } from './maintenanceModel'

const KINDS: readonly TriggerKind[] = ['DailyTrigger', 'WeeklyTrigger', 'IntervalTrigger', 'StartupTrigger']
const FRESH: TriggerDraft = { kind: 'DailyTrigger', at: 3, day: 'Sunday', every: 24, stopAfter: null }

export function TriggerDialog({ open, initial, busy, onClose, onSave }: { open: boolean; initial: TriggerDraft | null; busy: boolean; onClose: () => void; onSave: (trigger: TaskTriggerInfo) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t(initial ? 'web_admin_maint_edit_trigger' : 'web_admin_maint_add_trigger_title')} busy={busy} size="normal">
      {open && <TriggerForm initial={initial} busy={busy} onClose={onClose} onSave={onSave} />}
    </WebDialog>
  )
}

function TriggerForm({ initial, busy, onClose, onSave }: { initial: TriggerDraft | null; busy: boolean; onClose: () => void; onSave: (trigger: TaskTriggerInfo) => void }) {
  const { t } = useTranslation()
  const [d, setD] = useState<TriggerDraft>(initial ?? FRESH)
  const set = (patch: Partial<TriggerDraft>) => setD((x) => ({ ...x, ...patch }))
  const hoursLabel = (h: number) => (h < 1 ? t('web_admin_maint_every_minutes', { count: Math.round(h * 60) }) : t('web_admin_maint_every_hours', { count: h }))
  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault()
        onSave(fromDraft(d))
      }}
      data-admin-trigger-dialog
    >
      <div className={form.field}>
        <span className={form.label}>{t('web_admin_maint_runs')}</span>
        <Select value={d.kind} onChange={(v) => set({ kind: v as TriggerKind })} options={KINDS.map((k) => ({ value: k, label: t(`web_admin_maint_kind_${k}`) }))} label={t('web_admin_maint_runs')} width={432} name="trigger-kind" />
      </div>
      {(d.kind === 'DailyTrigger' || d.kind === 'WeeklyTrigger') && (
        <div className={form.inline}>
          {d.kind === 'WeeklyTrigger' && (
            <div className={form.field}>
              <span className={form.label}>{t('web_admin_maint_on')}</span>
              <Select value={d.day} onChange={(v) => set({ day: v as WeekDay })} options={DAYS.map((day) => ({ value: day, label: t(`web_admin_maint_day_${day}`) }))} label={t('web_admin_maint_on')} width={200} name="trigger-day" />
            </div>
          )}
          <div className={form.field}>
            <span className={form.label}>{t('web_admin_maint_at')}</span>
            <TimeField value={d.at} onChange={(at) => set({ at })} label={t('web_admin_maint_at')} to={23.5} name="trigger-at" />
          </div>
        </div>
      )}
      {d.kind === 'IntervalTrigger' && (
        <div className={form.field}>
          <span className={form.label}>{t('web_admin_maint_every')}</span>
          <Select value={String(d.every)} onChange={(v) => set({ every: Number(v) })} options={INTERVAL_HOURS.map((h) => ({ value: String(h), label: hoursLabel(h) }))} label={t('web_admin_maint_every')} width={200} name="trigger-every" />
        </div>
      )}
      {d.kind !== 'StartupTrigger' && (
        <div className={form.field}>
          <span className={form.label}>{t('web_admin_maint_stop_after')}</span>
          <NumberField value={d.stopAfter} onChange={(n) => set({ stopAfter: n && n > 0 ? n : null })} label={t('web_admin_maint_stop_after')} min={1} max={24} integer unit={t('web_admin_maint_hours_unit')} placeholder="—" />
          <span className={form.help}>{t('web_admin_maint_stop_after_help')}</span>
        </div>
      )}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose} disabled={busy}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" type="submit" loading={busy} data-admin-trigger-save>
          {t(initial ? 'web_admin_kit_save' : 'web_admin_maint_add_trigger')}
        </WebButton>
      </DialogButtons>
    </form>
  )
}
