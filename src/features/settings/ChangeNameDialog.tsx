// "Change name": one field with the current name; says plainly that the new name is the one to sign in with.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { accountFailure, applyNewName, cleanName, NAME_PROBLEM_KEY, nameProblem, renameSelf } from '../../api/account'
import { useSession } from '../../api/session'
import { toast } from '../../app/toast'
import { Field } from '../../ui/web/Field'
import { AccountDialog } from '../common/account/AccountDialog'
import { keepPictureAfterRename } from './ownPicture'

export function ChangeNameDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const session = useSession()
  const [name, setName] = useState(session?.user.name ?? session?.userDto.Name ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!session) return null

  const save = async () => {
    setError(null)
    const p = nameProblem(name, session.user.name)
    if (p) return setProblem(t(NAME_PROBLEM_KEY[p]))
    const next = cleanName(name)
    if (next === (session.user.name ?? '')) return onClose()
    setBusy(true)
    try {
      await renameSelf(session.api, session.user.id, next)
      applyNewName(session.server.id, session.user.id, next)
      if (session.user.primaryImageTag) await keepPictureAfterRename(session.api, session.server.id, session.user.id)
      toast(t('web_account_name_saved'))
      onClose()
    } catch (e) {
      const why = accountFailure(e, 'name')
      if (why === 'name-unavailable') setProblem(t('web_account_name_taken'))
      else setError(t('web_account_save_failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountDialog kind="name" title={t('web_change_name')} saveLabel={t('save')} busy={busy} error={error} onSave={() => void save()} onClose={onClose}>
      <Field id="account-name" label={t('web_account_name_label')} error={problem} help={t('web_account_name_note')}>
        {(wiring) => (
          <input
            {...wiring}
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setProblem(null)
            }}
          />
        )}
      </Field>
    </AccountDialog>
  )
}
