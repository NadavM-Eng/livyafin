// One person asking to request content, in the "Waiting for approval" list (board SA-Access-Queue): name with the "Request content" tag, no language, why they ask (no request account, or one that can't request) with their note in italics, how long they waited, and "Decline…" / "Approve"; a card on a phone.
import { useTranslation } from 'react-i18next'
import type { AccessRow } from '../../../api/seerrAccess/types'
import { WebButton } from '../../../ui/web/WebButton'
import { durationText } from '../signups/signupsModel'
import { AccessNameCells } from './AccessNameCells'
import { reasonKey } from './accessModel'
import listCss from '../ui/WaitingList.module.css'
import own from './AccessLine.module.css'

export type AccessAction = 'approve' | 'decline'

export function AccessLine({ row, now, busy, onAction }: { row: AccessRow; now: number; busy: boolean; onAction: (a: AccessAction, row: AccessRow) => void }) {
  const { t, i18n } = useTranslation()
  return (
    <li className={listCss.row} data-admin-access={row.id} data-state={row.state} data-kind="access">
      <AccessNameCells row={row} />
      <span className={`${listCss.noteCell} ${own.reasonCell}`} data-admin-access-reason={row.reason}>
        <span>{t(reasonKey(row))}</span>
        {row.note && (
          <span className={own.note} dir="auto">
            “{row.note}”
          </span>
        )}
      </span>
      <span className={listCss.whenCell}>{durationText(Math.max(0, now - Date.parse(row.createdAt)), i18n.language)}</span>
      <span className={listCss.actions} role="group" aria-label={t('web_admin_access_actions', { p1: row.name })}>
        <WebButton kind="textDanger" disabled={busy} onClick={() => onAction('decline', row)} data-admin-access-action="decline">
          {t('web_admin_access_decline_open')}
        </WebButton>
        <WebButton kind="primary" loading={busy} onClick={() => onAction('approve', row)} data-admin-access-action="approve">
          {t('web_admin_access_approve')}
        </WebButton>
      </span>
    </li>
  )
}
