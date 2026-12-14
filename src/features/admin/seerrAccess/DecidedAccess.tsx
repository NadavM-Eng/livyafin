// "Decided (n)" under the waiting list in "Waiting for approval", closed at first: everyone who got Seerr access through us (asked, or given at sign-up) or was declined, when and by which administrator, what they got (a new Seerr account or request permission, and a warning when their requests approve themselves) or why they were declined, and Remove. The server drops these after 30 days.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccessRow } from '../../../api/seerrAccess/types'
import { isolate } from '../../../lib/bidi'
import { useUsersList } from '../api/users'
import { WebButton } from '../../../ui/web/WebButton'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { useAdminAction } from '../ui/useAdminAction'
import { durationText } from '../signups/signupsModel'
import { AccessNameCells } from './AccessNameCells'
import listCss from '../ui/WaitingList.module.css'
import own from './AccessLine.module.css'
import { autoApproveShortKey, errorKey, grantKey, reasonKey } from './accessModel'
import { accessAdminApi, useDecidedAccess, useRefreshAccess } from './accessQueries'
import { normaliseId } from '../api/ids'

export function DecidedAccess({ now }: { now: number }) {
  const { t, i18n } = useTranslation()
  const decided = useDecidedAccess()
  const users = useUsersList()
  const refresh = useRefreshAccess()
  const [open, setOpen] = useState(false)
  const removing = useAdminAction<AccessRow>((e, row) => t('web_admin_access_remove_failed', { p1: isolate(row.name), p2: t(errorKey(e)) }), refresh)
  const rows = [...(decided.data ?? [])].sort((a, b) => Date.parse(b.decidedAt ?? b.createdAt) - Date.parse(a.decidedAt ?? a.createdAt))
  if (rows.length === 0) return null

  const adminName = (id: string | null) => {
    const hit = id ? (users.data ?? []).find((u) => normaliseId(u.Id) === normaliseId(id)) : undefined
    return hit?.Name ?? t('web_admin_access_by_unknown')
  }
  const remove = async (row: AccessRow) => {
    const api = accessAdminApi()
    if (!api) return
    await removing.run(async () => {
      await api.remove(row.id)
      notice(t('web_admin_access_removed_notice', { p1: isolate(row.name) }))
    }, row)
  }

  return (
    // the table box sets the rows' columns (and the phone cards below its width), as for the waiting list
    <div className={listCss.tableBox} data-admin-access-decided={open ? 'open' : 'closed'}>
      <WebButton kind="text" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={own.decidedToggle} data-admin-access-decided-toggle>
        <span className={open ? own.chevronOpen : own.chevron} aria-hidden="true">
          ›
        </span>
        {t('web_admin_access_decided', { count: rows.length })}
      </WebButton>
      {open && (
        <ul className={listCss.list} aria-label={t('web_admin_access_decided', { count: rows.length })}>
          {rows.map((row) => {
            const approved = row.state === 'approved'
            const ago = durationText(Math.max(0, now - Date.parse(row.decidedAt ?? row.createdAt)), i18n.language)
            const got = approved ? grantKey(row.granted) : null
            const auto = approved ? autoApproveShortKey(row.granted) : null
            const outcome = [approved ? (got ? t(got) : null) : row.declineReason ? `“${row.declineReason}”` : null, t('web_admin_access_by', { p1: isolate(adminName(row.decidedBy)) })]
              .filter(Boolean)
              .join(' · ')
            return (
              <li key={row.id} className={listCss.row} data-admin-access-decided-row={row.id} data-state={row.state}>
                <AccessNameCells row={row} />
                <span className={`${listCss.noteCell} ${own.reasonCell}`}>
                  <span>{t(reasonKey(row))}</span>
                  <span className={own.outcome} dir="auto">
                    {outcome}
                  </span>
                  {auto && (
                    <span className={own.autoWarn} data-admin-access-auto>
                      <LineIcon name="warn" size={14} />
                      {t(auto)}
                    </span>
                  )}
                </span>
                <span className={listCss.whenCell}>
                  <span className={approved ? undefined : listCss.warnText}>{t(approved ? 'web_admin_access_state_approved_ago' : 'web_admin_access_state_declined_ago', { p1: ago })}</span>
                </span>
                <span className={listCss.actions}>
                  <WebButton kind="text" loading={removing.busyKey?.id === row.id} onClick={() => void remove(row)} data-admin-access-action="remove">
                    {t('web_admin_access_remove')}
                  </WebButton>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
