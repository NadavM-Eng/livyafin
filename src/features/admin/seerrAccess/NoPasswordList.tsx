// "Without a password (n)" in "Waiting for approval", closed at first: accounts left without a password (Jellyfin 12 cannot say which; they are refused everywhere here), each with since when, what Seerr itself lets them do with the switch to turn it off, and "Has a password now".
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { Avatar } from '../ui/Avatar'
import { durationText } from '../signups/signupsModel'
import listCss from '../ui/WaitingList.module.css'
import own from './AccessLine.module.css'
import { useNoPasswordList } from './accessQueries'
import { RequestAccessRow } from './RequestAccessRow'

export function NoPasswordList({ now }: { now: number }) {
  const { t, i18n } = useTranslation()
  const list = useNoPasswordList()
  const [open, setOpen] = useState(false)
  const marks = list.data ?? []
  if (marks.length === 0) return null
  return (
    <div className={listCss.tableBox} data-admin-no-password={open ? 'open' : 'closed'}>
      <WebButton kind="text" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={own.decidedToggle} data-admin-no-password-toggle>
        <span className={open ? own.chevronOpen : own.chevron} aria-hidden="true">
          ›
        </span>
        {t('web_admin_nopw_title', { count: marks.length })}
      </WebButton>
      {open && (
        <ul className={own.noPasswordList} aria-label={t('web_admin_nopw_title', { count: marks.length })}>
          {marks.map((m) => (
            <li key={m.jellyfinUserId} className={own.noPasswordRow} data-admin-no-password-row={m.jellyfinUserId}>
              <span className={listCss.nameCell}>
                <Avatar name={m.name} id={m.jellyfinUserId} size={32} />
                <span className={listCss.nameLines}>
                  <span className={listCss.name} dir="auto">
                    {m.name}
                  </span>
                  <span className={listCss.small}>{t('web_admin_nopw_since', { p1: durationText(Math.max(0, now - Date.parse(m.at)), i18n.language) })}</span>
                </span>
              </span>
              <RequestAccessRow userId={m.jellyfinUserId} name={m.name} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
