// One user's Sign-in panel (board P-User): the password (set or remove, each in a dialog), remote access, lockout after wrong passwords, the session limit, and the sign-in and reset providers.
import type { UserDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuthProviders } from '../api/users'
import { draftPart } from '../api/useDraft'
import { FieldRows } from '../ui/FieldRows'
import type { Field } from '../ui/fieldList'
import { FormRow, RowAction, RowValue } from '../../../ui/web/FormRow'
import { NumberField } from '../../../ui/web/NumberField'
import { Panel } from '../ui/Panel'
import { useLockoutEnforced } from './lockout'
import { passwordState, usePasswordReported } from './passwordState'
import { PasswordDialog } from './UserDialogs'
import { REMOTE_FIELDS, SESSIONS_FIELD, type PolicyDraft } from './userFields'
import { providerOptions } from './userPolicy'

/** `user` is the saved account (its password and whether it may change its own details), not the draft. */
export function UserSignInPanel({ draft, user, userId, name }: { draft: PolicyDraft; user: UserDto; userId: string; name: string }) {
  const { t } = useTranslation()
  const policy = draftPart(draft, 'policy')
  const lockoutWorks = useLockoutEnforced()
  const passwordKnown = usePasswordReported()
  const providers = useAuthProviders()
  const [dialog, setDialog] = useState<null | 'password' | 'removePassword'>(null)
  const pol = policy.value
  // Jellyfin 12 says "has a password" for every account (security review 14 J2): there the page claims nothing
  const password = passwordState(user.HasPassword, passwordKnown)
  const provider = (k: 'AuthenticationProviderId' | 'PasswordResetProviderId', labelKey: string, list: Parameters<typeof providerOptions>[0]): Field => ({ path: ['policy', k], kind: 'select', label: labelKey, choices: providerOptions(list, pol[k]), fallback: '', width: 260 })
  return (
    <Panel name="sign-in" title={t('web_admin_user_signin')}>
      <div>
        <FormRow label={t('web_admin_user_password')} field="password" help={password === 'unknown' && passwordKnown === false ? t('web_admin_user_password_unknown_help') : undefined}>
          <RowValue>{t(password === 'set' ? 'web_admin_user_password_set' : password === 'none' ? 'web_admin_user_password_none' : 'web_admin_user_password_unknown')}</RowValue>
          <RowAction onClick={() => setDialog('password')} name="set-password">
            {t('web_admin_user_set_new')}
          </RowAction>
          {/* unknown (Jellyfin 12): Remove stays, removing an absent password changes nothing */}
          {password !== 'none' && (
            <RowAction onClick={() => setDialog('removePassword')} danger name="remove-password">
              {t('web_admin_user_remove')}
            </RowAction>
          )}
        </FormRow>
        <FieldRows fields={REMOTE_FIELDS} draft={draft} />
        <FormRow label={t('web_admin_user_lockout')} help={lockoutWorks === false ? `${t('web_admin_user_lockout_help')} ${t('web_admin_user_lockout_not_enforced')}` : t('web_admin_user_lockout_help')} changed={policy.changed('LoginAttemptsBeforeLockout')} field="LoginAttemptsBeforeLockout">
          {/* empty = never (-1); 0 is not offered: Jellyfin turns it into 3 (UserManager.cs:815-830) */}
          <NumberField
            value={(pol.LoginAttemptsBeforeLockout ?? -1) > 0 ? (pol.LoginAttemptsBeforeLockout ?? null) : null}
            onChange={(n) => policy.set('LoginAttemptsBeforeLockout', n ?? -1)}
            label={t('web_admin_user_lockout')}
            min={1}
            max={1000}
            integer
            width={160}
            placeholder={t('web_admin_user_lockout_never')}
          />
        </FormRow>
        <FieldRows
          fields={[SESSIONS_FIELD, provider('AuthenticationProviderId', 'web_admin_user_auth_provider', providers.data?.auth), provider('PasswordResetProviderId', 'web_admin_user_reset_provider', providers.data?.reset)]}
          draft={draft}
        />
      </div>
      <PasswordDialog open={dialog === 'password'} userId={user.Id ?? userId} name={name} onClose={() => setDialog(null)} />
      <PasswordDialog open={dialog === 'removePassword'} userId={user.Id ?? userId} name={name} remove canClaim={user.Policy?.EnableUserPreferenceAccess !== false} onClose={() => setDialog(null)} />
    </Panel>
  )
}
