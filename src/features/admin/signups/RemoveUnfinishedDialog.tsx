// "Remove" on an unfinished approval: confirm, delete the half-made Jellyfin account (never for a password reset: that account is the person's), and the request waits for a decision again.
import { useTranslation } from 'react-i18next'
import type { SignupRow } from '../../../api/signup'
import { isolate } from '../../../lib/bidi'
import { Confirm } from '../../../ui/web/Confirm'
import { notice } from '../ui/notices'
import { useAdminAction } from '../ui/useAdminAction'
import { isReset, removeUnfinished } from './approval'
import { describeSignupFailure, useApprovalDeps, useRefreshAfterDecision } from './signupQueries'

export function RemoveUnfinishedDialog({ row, onClose }: { row: SignupRow | null; onClose: () => void }) {
  const { t } = useTranslation()
  const deps = useApprovalDeps()
  const refresh = useRefreshAfterDecision()
  const { busy, run } = useAdminAction((e) => t('web_admin_signups_remove_failed', { p1: describeSignupFailure(e) }), refresh)
  if (!row) return null
  const reset = isReset(row)
  const confirm = () =>
    run(async () => {
      await removeUnfinished(deps, row)
      notice(t(reset ? 'web_admin_signups_reset_removed_notice' : 'web_admin_signups_removed_notice', { p1: isolate(row.username) }))
      onClose()
    })
  return (
    <Confirm
      open
      title={t(reset ? 'web_admin_signups_reset_remove_title' : 'web_admin_signups_remove_title', { p1: isolate(row.username) })}
      body={t(reset ? 'web_admin_signups_reset_remove_body' : 'web_admin_signups_remove_body')}
      cancelLabel={t(reset ? 'web_admin_signups_reset_keep' : 'web_admin_kit_cancel')}
      confirmLabel={t(reset ? 'web_admin_signups_reset_cancel_confirm' : 'web_admin_signups_remove')}
      tone="danger"
      busy={busy}
      onCancel={onClose}
      onConfirm={() => void confirm()}
      marker="admin-signup-remove"
    />
  )
}
