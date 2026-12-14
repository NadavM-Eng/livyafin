// One user's Profile panel (board P-User): the name, and Disable and Hide (an administrator cannot disable their own account).
import { useTranslation } from 'react-i18next'
import { FieldRows } from '../ui/FieldRows'
import { FormRow } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { TextInput } from '../../../ui/web/TextInput'
import { profileFields, type PolicyDraft } from './userFields'

export function UserProfilePanel({ name, onName, nameChanged, draft, self }: { name: string; onName: (v: string) => void; nameChanged: boolean; draft: PolicyDraft; self: boolean }) {
  const { t } = useTranslation()
  return (
    <Panel name="profile" title={t('web_admin_user_profile')}>
      <div>
        <FormRow label={t('web_admin_user_name')} changed={nameChanged} field="name">
          <TextInput value={name} onChange={onName} label={t('web_admin_user_name')} width={220} invalid={name.trim() === ''} maxLength={64} name="name" />
        </FormRow>
        <FieldRows fields={profileFields(self, draft.value.policy.IsDisabled)} draft={draft} />
      </div>
    </Panel>
  )
}
