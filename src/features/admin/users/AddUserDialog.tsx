// The "Add a user" dialog (board P-AddUser): name, optional password (left empty, a line says the account will be shared and cannot change its own name or password), library access starting with nothing ticked (a new account must not get a library by accident; a gold notice keeps Add off until a library is ticked or all are allowed); creating opens the new user's page for everything else.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStatsLibraries } from '../api/statsQueries'
import { useCreateUser, useUsersList } from '../api/users'
import { describeAdminError } from '../api/useAdminMutation'
import { isolate } from '../../../lib/bidi'
import { CreateUserError } from './createUser'
import { WebButton } from '../../../ui/web/WebButton'
import { CheckList } from '../../../ui/web/CheckList'
import { useNewAccountLockout } from '../signups/signupQueries'
import { TextInput } from '../../../ui/web/TextInput'
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { FieldError } from '../../../ui/web/FieldError'
import { Field } from '../../../ui/web/Field'
import { WebDialog } from '../../../ui/web/WebDialog'
import { normaliseId } from '../api/ids'
import { nameTaken } from '../../../lib/names'
import { Switch } from '../../../ui/inputs/Switch'

export function AddUserDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (userId: string) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_users_add_title')} size="form">
      {open && <AddUserForm onClose={onClose} onCreated={onCreated} />}
    </WebDialog>
  )
}

function AddUserForm({ onClose, onCreated }: { onClose: () => void; onCreated: (userId: string) => void }) {
  const { t } = useTranslation()
  const libraries = useStatsLibraries()
  const users = useUsersList()
  const create = useCreateUser()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [all, setAll] = useState(false)
  const [folders, setFolders] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const known = new Set((libraries.data ?? []).map((l) => l.id))
  const chosen = folders.filter((id) => known.has(id))
  const trimmed = name.trim()
  const taken = nameTaken(trimmed, (users.data ?? []).map((u) => u.Name))
  // never an account with no library by accident
  const noLibrary = !all && chosen.length === 0
  const lockoutAfter = useNewAccountLockout()

  const submit = () => {
    if (!trimmed || taken || noLibrary || create.isPending) return
    setError(null)
    create.mutate(
      { name: trimmed, password, allFolders: all, folders: chosen, lockoutAfter },
      {
        onSuccess: (user) => {
          onClose()
          const id = normaliseId(user.Id)
          if (id) onCreated(id)
        },
        onError: (e) =>
          setError(
            e instanceof CreateUserError && e.userId
              ? t(e.removed ? 'web_admin_users_add_failed_removed' : 'web_admin_users_add_failed_left', { p1: describeAdminError(e.cause), p2: isolate(trimmed) })
              : t('web_admin_users_add_failed', { p1: describeAdminError(e instanceof CreateUserError ? e.cause : e) }),
          ),
      },
    )
  }

  return (
    <form
      className={form.form}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      data-admin-add-user
    >
      <Field label={t('web_admin_users_add_name')} error={taken && t('web_admin_users_add_name_taken')}>
        <TextInput value={name} onChange={setName} label={t('web_admin_users_add_name')} width={480} invalid={taken} autoFocus maxLength={64} name="name" />
      </Field>
      <label className={form.field}>
        <span className={form.label}>{t('web_admin_users_add_password')}</span>
        <TextInput value={password} onChange={setPassword} label={t('web_admin_users_add_password')} width={480} type="password" autoComplete="new-password" name="password" />
        {/* an account without a password is made shared: it cannot change its own name or password (createUser.ts, security review 14 J3) */}
        {password === '' && (
          <span className={form.help} data-admin-add-user-shared>
            {t('web_admin_users_add_no_password')}
          </span>
        )}
      </label>
      <div className={form.switchRow}>
        <span>{t('web_admin_users_add_all_libraries')}</span>
        <Switch checked={all} onChange={setAll} label={t('web_admin_users_add_all_libraries')} />
      </div>
      {!all && (
        <CheckList
          items={(libraries.data ?? []).map((l) => ({ value: l.id, label: l.name }))}
          value={chosen}
          onChange={setFolders}
          label={t('web_admin_users_add_libraries')}
        />
      )}
      {error && <FieldError>{error}</FieldError>}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" type="submit" disabled={!trimmed || taken || noLibrary || create.isPending} data-admin-add-user-submit>
          {t('web_admin_users_add')}
        </WebButton>
      </DialogButtons>
    </form>
  )
}
