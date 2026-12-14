// One user's Permissions panel (board P-User): administrator (asked first, never for yourself), what the person may manage, Request content, deleting media, and changing their own account.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSetAdministrator } from '../api/users'
import { draftPart } from '../api/useDraft'
import { RequestAccessRow } from '../seerrAccess/RequestAccessRow'
import { Confirm } from '../../../ui/web/Confirm'
import { FieldRows } from '../ui/FieldRows'
import { FormRow, RowAction, RowValue } from '../../../ui/web/FormRow'
import { notice } from '../ui/notices'
import { Panel } from '../ui/Panel'
import { Select } from '../../../ui/web/Select'
import { MANAGE_FIELDS, OWN_ACCOUNT_FIELDS, type PolicyDraft } from './userFields'

export function UserPermissionsPanel({ draft, userId, name, self }: { draft: PolicyDraft; userId: string; name: string; self: boolean }) {
  const { t } = useTranslation()
  const policy = draftPart(draft, 'policy')
  const setAdmin = useSetAdministrator(userId)
  const [asking, setAsking] = useState(false)
  const pol = policy.value
  const deletionValue = pol.EnableContentDeletion ? 'all' : (pol.EnableContentDeletionFromFolders?.length ?? 0) > 0 ? 'some' : 'none'
  return (
    <Panel name="permissions" title={t('web_admin_user_permissions')}>
      <div>
        <FormRow label={t('web_admin_user_admin')} changed={policy.changed('IsAdministrator')} field="IsAdministrator" help={self && pol.IsAdministrator ? t('web_admin_user_self_body') : undefined}>
          <RowValue>{t(pol.IsAdministrator ? 'web_admin_user_yes' : 'web_admin_user_no')}</RowValue>
          {/* your own rights: faded with the reason under the row, as every self-protection (audit F16) */}
          <RowAction onClick={() => setAsking(true)} disabled={self && pol.IsAdministrator} name="admin">
            {t(pol.IsAdministrator ? 'web_admin_user_remove_admin' : 'web_admin_user_make_admin')}
          </RowAction>
        </FormRow>
        <FieldRows fields={MANAGE_FIELDS} draft={draft} />
        <RequestAccessRow userId={userId} name={name} />
        <FormRow label={t('web_admin_user_deletion')} changed={policy.changed('EnableContentDeletion') || policy.changed('EnableContentDeletionFromFolders')} field="EnableContentDeletion">
          <Select
            value={deletionValue}
            onChange={(x) => {
              policy.set('EnableContentDeletion', x === 'all')
              if (x !== 'some') policy.set('EnableContentDeletionFromFolders', [])
            }}
            options={[
              { value: 'none', label: t('web_admin_user_deletion_none') },
              { value: 'all', label: t('web_admin_user_deletion_all') },
              ...(deletionValue === 'some' ? [{ value: 'some', label: t('web_admin_user_deletion_some', { count: pol.EnableContentDeletionFromFolders?.length ?? 0 }) }] : []),
            ]}
            label={t('web_admin_user_deletion')}
            width={260}
          />
        </FormRow>
        <FieldRows fields={OWN_ACCOUNT_FIELDS} draft={draft} />
      </div>
      <Confirm
        open={asking}
        // both directions start on Cancel: granting full control of the server is as weighty as taking it away
        tone="danger"
        title={t(pol.IsAdministrator ? 'web_admin_user_remove_admin_title' : 'web_admin_user_make_admin_title', { p1: name })}
        body={t(pol.IsAdministrator ? 'web_admin_user_remove_admin_body' : 'web_admin_user_make_admin_body', { p1: name })}
        confirmLabel={t(pol.IsAdministrator ? 'web_admin_user_remove_admin' : 'web_admin_user_make_admin')}
        onCancel={() => setAsking(false)}
        busy={setAdmin.isPending}
        onConfirm={() => {
          const next = !pol.IsAdministrator
          setAdmin.mutate(next, {
            onSuccess: () => {
              setAsking(false)
              notice(t(next ? 'web_admin_user_admin_made' : 'web_admin_user_admin_removed', { p1: name }))
            },
          })
        }}
      />
    </Panel>
  )
}
