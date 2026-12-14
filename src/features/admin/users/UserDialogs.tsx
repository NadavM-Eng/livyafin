// The small dialogs of a user's page: choose channels or devices, set or remove the password (acts at once; removing also switches off "Can change their own name and password" unless unticked), and add access hours (goes into the draft).
import type { AccessSchedule, DynamicDayOfWeek } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { notice } from '../ui/notices'
import { Confirm } from '../../../ui/web/Confirm'
import { useRemovePassword, useSetPassword } from '../api/users'
import { describeAdminError } from '../api/useAdminMutation'
import { isolate } from '../../../lib/bidi'
import { SharedMarkError } from './removePassword'
import { WebButton } from '../../../ui/web/WebButton'
import { CheckBox } from '../../../ui/web/CheckBox'
import { CheckList, type CheckItem } from '../../../ui/web/CheckList'
import { Select } from '../../../ui/web/Select'
import { TimeField } from '../../../ui/web/TimeField'
import { TextInput } from '../../../ui/web/TextInput'
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { FieldError } from '../../../ui/web/FieldError'
import { Field } from '../../../ui/web/Field'
import styles from './UserDialogs.module.css'
import { dayName } from './usersModel'
import { WebDialog } from '../../../ui/web/WebDialog'

/** Pick some of a list (board S-Overview-Users): with `allLabel` an "All …" box (mixed when some are chosen) and a search; a count under the list; `intro` says what the choice does. */
export function ChooseDialog(props: {
  open: boolean
  title: string
  allLabel?: string
  all: boolean
  items: readonly CheckItem[]
  chosen: readonly string[]
  empty: string
  intro?: string
  searchLabel?: string
  onClose: () => void
  onDone: (all: boolean, chosen: string[]) => void
}) {
  return (
    <WebDialog open={props.open} onClose={props.onClose} title={props.title} size="form">
      {props.open && <ChooseForm {...props} />}
    </WebDialog>
  )
}

function ChooseForm({ title, allLabel, all: all0, items, chosen: chosen0, empty, intro, searchLabel, onClose, onDone }: Parameters<typeof ChooseDialog>[0]) {
  const { t } = useTranslation()
  const ids = items.map((i) => i.value)
  // "all" shows every item ticked; it ends when one is unticked
  const [chosen, setChosen] = useState<string[]>(all0 ? ids : chosen0.filter((c) => ids.includes(c)))
  const [query, setQuery] = useState('')
  const all = allLabel != null && items.length > 0 && chosen.length === items.length
  const q = query.trim().toLocaleLowerCase()
  const shown = q ? items.filter((i) => `${i.label} ${i.detail ?? ''}`.toLocaleLowerCase().includes(q)) : items
  return (
    <div className={form.form} data-admin-choose>
      {intro && <p className={form.help}>{intro}</p>}
      {items.length === 0 ? (
        <p className={form.help}>{empty}</p>
      ) : (
        <>
          {allLabel && (
            <CheckBox checked={all} mixed={!all && chosen.length > 0} onChange={() => setChosen(all ? [] : ids)} marker="all">
              {allLabel}
            </CheckBox>
          )}
          {allLabel && items.length > 6 && <TextInput value={query} onChange={setQuery} label={searchLabel ?? title} placeholder={searchLabel} width="full" name="search" />}
          <CheckList items={shown} value={chosen} onChange={setChosen} label={title} column className={styles.list} />
          {allLabel && <p className={form.help}>{t('web_admin_user_chosen_count', { p1: chosen.length, p2: items.length })}</p>}
        </>
      )}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" onClick={() => onDone(all, all ? [] : chosen)}>
          {t('web_admin_user_done')}
        </WebButton>
      </DialogButtons>
    </div>
  )
}

/**
 * Set a new password (two fields that must match), or with `remove` confirm removing it. Both act at once. `canClaim`:
 * the account may still change its own name and password, so removing offers to switch that off, ticked (security
 * review 15 J8: on Jellyfin 12 a password-less account with the switch on counts as personal and can be claimed).
 */
export function PasswordDialog({ open, userId, name, remove, canClaim, onClose }: { open: boolean; userId: string; name: string; remove?: boolean; canClaim?: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const setPassword = useSetPassword(userId)
  if (remove) return open ? <RemovePasswordConfirm userId={userId} name={name} canClaim={!!canClaim} onClose={onClose} /> : null
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_user_new_password_title', { p1: name })} size="normal">
      {open && (
        <PasswordForm
          name={name}
          busy={setPassword.isPending}
          onClose={onClose}
          onSave={(pw) =>
            setPassword.mutate(pw, {
              onSuccess: () => {
                onClose()
                notice(t('web_admin_user_password_saved'))
              },
            })
          }
        />
      )}
    </WebDialog>
  )
}

/** Remove the password; ticked by default, also switch off own name and password (unticked: the person sets a new one). */
function RemovePasswordConfirm({ userId, name, canClaim, onClose }: { userId: string; name: string; canClaim: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const removeM = useRemovePassword(userId)
  const [shared, setShared] = useState(true)
  const mark = canClaim && shared
  return (
    <Confirm
      open
      tone="danger"
      title={t('web_admin_user_remove_password_title', { p1: name })}
      body={t('web_admin_user_remove_password_body', { p1: name })}
      confirmLabel={t('web_admin_user_remove_password_confirm')}
      busy={removeM.isPending}
      onCancel={onClose}
      onConfirm={() =>
        removeM.mutate(
          { shared: mark },
          {
            onSuccess: () => {
              onClose()
              notice(t('web_admin_user_password_removed'))
            },
            onError: (e) => {
              onClose()
              notice(e instanceof SharedMarkError ? t('web_admin_user_remove_password_shared_failed') : describeAdminError(e), { kind: 'error' })
            },
          },
        )
      }
      marker="admin-remove-password"
    >
      {canClaim && (
        <>
          <CheckBox checked={shared} onChange={setShared} marker="mark-shared">
            {t('web_admin_user_remove_password_shared_check')}
          </CheckBox>
          <p className={form.help}>{t('web_admin_user_remove_password_shared_help', { p1: isolate(name) })}</p>
        </>
      )}
    </Confirm>
  )
}

function PasswordForm({ name, busy, onClose, onSave }: { name: string; busy: boolean; onClose: () => void; onSave: (pw: string) => void }) {
  const { t } = useTranslation()
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const differ = b !== '' && a !== b
  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (a && a === b && !busy) onSave(a)
      }}
      data-admin-password
    >
      <Field label={t('web_admin_user_new_password')}>
        <TextInput value={a} onChange={setA} label={t('web_admin_user_new_password')} type="password" autoComplete="new-password" width="full" autoFocus />
      </Field>
      <Field label={t('web_admin_user_repeat_password')} error={differ && t('web_admin_user_passwords_differ')}>
        <TextInput value={b} onChange={setB} label={t('web_admin_user_repeat_password')} type="password" autoComplete="new-password" width="full" invalid={differ} />
      </Field>
      <p className={form.help}>{t('web_admin_user_password_help', { p1: name })}</p>
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" type="submit" disabled={!a || a !== b || busy}>
          {t('web_admin_user_save_password')}
        </WebButton>
      </DialogButtons>
    </form>
  )
}

const DAYS: readonly DynamicDayOfWeek[] = ['Everyday', 'Weekday', 'Weekend', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** Add access hours (board S-Overview-Users): days, from and to as our time fields; the hours already set are listed on the page with their own ×. */
export function AddHoursDialog({ open, name, onClose, onAdd }: { open: boolean; name: string; onClose: () => void; onAdd: (entry: AccessSchedule) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_user_add_hours_title')} size="normal">
      {open && <AddHoursForm name={name} onClose={onClose} onAdd={onAdd} />}
    </WebDialog>
  )
}

function AddHoursForm({ name, onClose, onAdd }: { name: string; onClose: () => void; onAdd: (entry: AccessSchedule) => void }) {
  const { t, i18n } = useTranslation()
  const [day, setDay] = useState<DynamicDayOfWeek>('Weekday')
  const [from, setFrom] = useState(16)
  const [to, setTo] = useState(20)
  const bad = to <= from
  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (!bad) onAdd({ DayOfWeek: day, StartHour: from, EndHour: to })
      }}
      data-admin-schedule
    >
      <Field label={t('web_admin_user_schedule_day')} as="div">
        <Select value={day} onChange={(x) => setDay(x as DynamicDayOfWeek)} options={DAYS.map((d) => ({ value: d, label: dayName(t, d, i18n.language) }))} label={t('web_admin_user_schedule_day')} width={432} name="days" />
      </Field>
      <div className={form.inline}>
        <Field label={t('web_admin_user_schedule_from')} as="div">
          <TimeField value={from} onChange={setFrom} label={t('web_admin_user_schedule_from')} to={23.5} name="from" />
        </Field>
        <Field label={t('web_admin_user_schedule_to')} as="div">
          <TimeField value={to} onChange={setTo} label={t('web_admin_user_schedule_to')} from={0.5} invalid={bad} name="to" />
        </Field>
      </div>
      {bad ? <FieldError>{t('web_admin_user_schedule_bad')}</FieldError> : <p className={form.help}>{t('web_admin_user_schedule_help', { p1: name })}</p>}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" type="submit" disabled={bad} data-admin-schedule-add>
          {t('web_admin_user_schedule_add')}
        </WebButton>
      </DialogButtons>
    </form>
  )
}
