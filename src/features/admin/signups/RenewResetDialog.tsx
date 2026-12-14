// "Send to the device that asked" on an expired reset link: a confirmation first, because a reset from that device goes around the owner's own channel (security review F3); then a fresh one-time password on the same ticket.
import { useTranslation } from 'react-i18next'
import type { SignupRow } from '../../../api/signup'
import { isolate } from '../../../lib/bidi'
import { Confirm } from '../../../ui/web/Confirm'
import { notice } from '../ui/notices'
import { useAdminAction } from '../ui/useAdminAction'
import { renewLink } from './approval'
import { describeSignupFailure, useApprovalDeps, useRefreshAfterDecision } from './signupQueries'

export function RenewResetDialog({ row, onClose }: { row: SignupRow | null; onClose: () => void }) {
  const { t } = useTranslation()
  const deps = useApprovalDeps()
  const refresh = useRefreshAfterDecision()
  const { busy, run } = useAdminAction((e) => t('web_admin_signups_renew_failed', { p1: describeSignupFailure(e) }), refresh)
  if (!row) return null
  const confirm = () =>
    run(async () => {
      await renewLink(deps, row)
      notice(t('web_admin_signups_renewed', { p1: isolate(row.username) }))
      onClose()
    })
  return (
    <Confirm
      open
      title={t('web_admin_signups_renew_reset_title', { p1: isolate(row.username) })}
      body={t('web_admin_signups_renew_reset_body', { p1: isolate(row.deviceName ?? '?') })}
      confirmLabel={t('web_admin_signups_renew_device')}
      busy={busy}
      onCancel={onClose}
      onConfirm={() => void confirm()}
      marker="admin-signup-renew"
    />
  )
}
