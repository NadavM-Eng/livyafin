// The device dialogs: rename one device, and "Clean up old devices" (choose how long unused, see who loses which devices, remove them all at once).
import form from '../../../ui/web/DialogForm.module.css'
import { Field } from '../../../ui/web/Field'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { notice } from '../ui/notices'
import { WebButton } from '../../../ui/web/WebButton'
import { adminWhen } from '../ui/adminWhen'
import { Avatar } from '../ui/Avatar'
import { Select } from '../../../ui/web/Select'
import { TextInput } from '../../../ui/web/TextInput'
import { reportRemoval, useRemoveDevices, useRenameDevice } from './deviceMutations'
import styles from './Devices.module.css'
import { byPerson, CLEANUP_DAYS, cleanupCandidates, type DeviceRow } from './devicesModel'
import { WebDialog } from '../../../ui/web/WebDialog'

export function RenameDeviceDialog({ device, onClose }: { device: DeviceRow | null; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={device != null} onClose={onClose} title={t('web_admin_devices_rename_title', { p1: device?.name ?? '' })} size="normal">
      {device && <RenameForm device={device} onClose={onClose} />}
    </WebDialog>
  )
}

function RenameForm({ device, onClose }: { device: DeviceRow; onClose: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState(device.name)
  const rename = useRenameDevice()
  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault()
        rename.mutate(
          { id: device.id, name },
          {
            onSuccess: () => {
              notice(t('web_admin_devices_renamed'))
              onClose()
            },
          },
        )
      }}
      data-admin-rename-device
    >
      <Field label={t('web_admin_devices_rename_field')} help={t('web_admin_devices_rename_help')}>
        <TextInput value={name} onChange={setName} label={t('web_admin_devices_rename_field')} width="full" autoFocus maxLength={64} name="device-name" />
      </Field>
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" type="submit" disabled={rename.isPending} data-admin-rename-save>
          {t('web_admin_devices_rename')}
        </WebButton>
      </DialogButtons>
    </form>
  )
}

export function CleanDevicesDialog({ open, rows, now, onClose }: { open: boolean; rows: readonly DeviceRow[]; now: number; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    // the same head as every destructive question: the red warning sign and a question (audit F20)
    <WebDialog open={open} onClose={onClose} title={t('web_admin_devices_clean_question')} icon="danger" size="form">
      {open && <CleanForm rows={rows} now={now} onClose={onClose} />}
    </WebDialog>
  )
}

function CleanForm({ rows, now, onClose }: { rows: readonly DeviceRow[]; now: number; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const [days, setDays] = useState(90)
  const remove = useRemoveDevices()
  const gone = cleanupCandidates(rows, days, now)
  const people = byPerson(gone)
  const date = (ms: number) => adminWhen(ms, now, i18n.language, true)
  return (
    <div className={styles.cleanBody} data-admin-clean-devices>
      <div className={styles.cleanRow}>
        <span>{t('web_admin_devices_clean_unused')}</span>
        <Select value={String(days)} onChange={(v) => setDays(Number(v))} options={CLEANUP_DAYS.map((d) => ({ value: String(d), label: t('web_admin_devices_days', { count: d }) }))} label={t('web_admin_devices_clean_unused')} width={150} name="clean-days" />
      </div>
      <p className={styles.cleanCount} aria-live="polite">
        {gone.length === 0 ? t('web_admin_devices_clean_none') : t('web_admin_devices_clean_count', { count: gone.length, p1: t('web_admin_devices_people', { count: people.length }) })}
      </p>
      {gone.length > 0 && (
        <ul className={styles.cleanList}>
          {people.map((g) => (
            <li key={g.userId ?? 'none'} className={styles.cleanPerson}>
              <Avatar name={g.userName ?? '?'} id={g.userId ?? 'none'} size={28} />
              <span className={styles.strong} dir="auto">
                {g.userName ?? t('web_admin_devices_who_unknown')}
              </span>
              <span className={styles.muted} dir="auto">
                {g.devices.length === 1
                  ? `${g.devices[0]?.name} · ${date(g.devices[0]?.lastUsed ?? 0)}`
                  : t('web_admin_devices_clean_several', { count: g.devices.length, p1: date(g.last) })}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className={form.help}>{t('web_admin_devices_clean_help')}</p>
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton
          kind="danger"
          disabled={gone.length === 0 || remove.isPending}
          onClick={() =>
            remove.mutate(
              gone.map((r) => r.id),
              {
                // on a partial failure the dialog stays open on what is left (the list has refreshed)
                onSuccess: (result) => {
                  if (reportRemoval(result, t('web_admin_devices_removed_many', { count: result.removed }))) onClose()
                },
              },
            )
          }
          data-admin-clean-confirm
        >
          {t('web_admin_devices_remove_many', { count: gone.length })}
        </WebButton>
      </DialogButtons>
    </div>
  )
}
