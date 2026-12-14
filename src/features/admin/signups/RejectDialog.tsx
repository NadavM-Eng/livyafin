// "Reject" on a sign-up request (board SA-More): a confirmation saying the request is closed and erased after 30 days, and that the person sees "Your request was not approved" on the device the request came from. No email (owner, 2026-12-08: mail comes later).
import { useTranslation } from 'react-i18next'
import { signupApi, type SignupRow } from '../../../api/signup'
import { isolate } from '../../../lib/bidi'
import { Confirm } from '../../../ui/web/Confirm'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { useAdminAction } from '../ui/useAdminAction'
import { describeSignupFailure, useRefreshAfterDecision } from './signupQueries'
import styles from './Signups.module.css'

export function RejectDialog({ row, onClose }: { row: SignupRow | null; onClose: () => void }) {
  const { t } = useTranslation()
  const refresh = useRefreshAfterDecision()
  const { busy, run } = useAdminAction((e) => t('web_admin_signups_reject_failed', { p1: describeSignupFailure(e) }), refresh)
  if (!row) return null
  const confirm = () =>
    run(async () => {
      await signupApi.admin.reject(row.id, { notify: false })
      notice(t('web_admin_signups_rejected_notice', { p1: isolate(row.username) }))
      onClose()
    })
  return (
    <Confirm
      open
      title={t('web_admin_signups_reject_title', { p1: isolate(row.username) })}
      body={t('web_admin_signups_reject_body')}
      confirmLabel={t('web_admin_signups_reject')}
      tone="danger"
      busy={busy}
      onCancel={onClose}
      onConfirm={() => void confirm()}
      marker="admin-signup-reject"
    >
      <p className={styles.quietNote}>
        <LineIcon name="info" />
        <span>{t('web_admin_signups_reject_seen', { p1: isolate(row.username) })}</span>
      </p>
    </Confirm>
  )
}
