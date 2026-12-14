// "Can request content" in the Permissions panel of a person's admin page: a switch read fresh from Seerr that gives request access (the same grant as approving an ask) or takes it away, with one line on auto-approval, a Seerr administrator, an account that may never request (or "Has a password now" for one left without a password), or Seerr being unreachable.
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { isolate } from '../../../lib/bidi'
import { FormRow, RowAction, RowValue, SwitchRow } from '../../../ui/web/FormRow'
import { notice } from '../ui/notices'
import { useAdminAction } from '../ui/useAdminAction'
import { autoApproveKey, autoApproveShortKey, errorCode, errorKey, STATE_KEY } from './accessModel'
import { accessAdminApi, accessKeys, usePersonAccess } from './accessQueries'
import type { SeerrConnectionState } from '../../../api/seerrAccess'
import { Switch } from '../../../ui/inputs/Switch'

const CONNECTION_STATES: readonly string[] = ['not_configured', 'unreachable', 'bad_key', 'csrf_on', 'jellyfin_login_off', 'unsafe']

export function RequestAccessRow({ userId, name }: { userId: string; name: string }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const person = usePersonAccess(userId)
  const { busy, run: act } = useAdminAction(
    (e) => t('web_admin_person_change_failed', { p1: t(errorKey(e)) }),
    () => Promise.all([accessKeys.person(userId), accessKeys.list(), accessKeys.decided(), accessKeys.noPassword()].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  )
  const api = accessAdminApi()
  const label = t('web_admin_person_request')
  if (!api || person.data === null) return null

  // Seerr not connected or not answering: the switch stays, off and disabled, with the connection's own words
  if (person.isError) {
    const code = errorCode(person.error)
    const why = code && CONNECTION_STATES.includes(code) ? t(STATE_KEY[code as SeerrConnectionState]) : t(errorKey(person.error))
    return <SwitchRow label={label} checked={false} onChange={() => undefined} disabled help={why} field="seerr-request" />
  }
  const p = person.data
  if (!p) return <SwitchRow label={label} checked={false} onChange={() => undefined} disabled field="seerr-request" />

  if (p.state === 'seerr_admin') {
    return (
      <FormRow label={label} help={t('web_admin_person_seerr_admin')} field="seerr-request">
        <RowValue>{t('web_admin_person_always')}</RowValue>
      </FormRow>
    )
  }

  /** One change in Seerr or our list, then everything that shows it is read again. */
  const change = (on: boolean) =>
    act(async () => {
      if (on) {
        const g = await api.grant(userId)
        notice(t('web_admin_access_approved_permission', { p1: isolate(name) }))
        const warn = autoApproveKey(g)
        if (warn) notice(t(warn, { p1: isolate(name) }), { kind: 'warn' })
      } else {
        await api.revoke(userId)
        notice(t('web_admin_person_revoked', { p1: isolate(name) }))
      }
    })

  // an account that may never request here (shared, disabled, or left without a password): off, unless Seerr itself
  // still lets them request, which can only be turned off (security review 17, S2); Jellyfin 12 cannot say who has
  // a password, so only an administrator takes someone off that list
  if (p.state === 'not_eligible') {
    const why = t(p.notEligible === 'disabled' ? 'web_admin_person_disabled' : p.notEligible === 'no_password' ? 'web_admin_person_no_password' : 'web_admin_person_shared')
    return (
      <FormRow label={label} help={p.seerrCanRequest ? `${why} ${t('web_admin_person_seerr_still')}` : why} field="seerr-request">
        {p.notEligible === 'no_password' && (
          <RowAction onClick={() => void act(async () => api.clearNoPassword(userId))} disabled={busy} name="has-password">
            {t('web_admin_person_has_password')}
          </RowAction>
        )}
        <Switch checked={p.seerrCanRequest === true} onChange={(v) => !v && void change(false)} disabled={busy || !p.seerrCanRequest} label={label} />
      </FormRow>
    )
  }

  const on = p.state === 'can_request'
  const auto = on ? autoApproveShortKey({ seerrUserId: p.seerrUserId ?? 0, imported: false, autoApprove: p.autoApprove }) : null
  const help = p.state === 'no_account' ? t('web_admin_person_no_account') : auto ? t(auto) : undefined
  return <SwitchRow label={label} checked={on} onChange={(v) => void change(v)} disabled={busy} help={help} field="seerr-request" />
}
