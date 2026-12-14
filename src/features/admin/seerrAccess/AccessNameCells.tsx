// The first two cells of an access row, the same in the waiting and decided lists: avatar, name with the "Request content" tag, and the empty language cell.
import { useTranslation } from 'react-i18next'
import type { AccessRow } from '../../../api/seerrAccess/types'
import { Avatar } from '../ui/Avatar'
import { LineIcon } from '../../../ui/web/LineIcon'
import listCss from '../ui/WaitingList.module.css'
import own from './AccessLine.module.css'

export function AccessNameCells({ row }: { row: AccessRow }) {
  const { t } = useTranslation()
  return (
    <>
      <span className={listCss.nameCell}>
        <Avatar name={row.name} id={row.jellyfinUserId} size={32} />
        <span className={listCss.nameLines}>
          <span className={listCss.name} dir="auto">
            {row.name}
          </span>
          <span className={own.tag}>
            <LineIcon name="request" size={12} />
            {t('web_admin_access_tag')}
          </span>
        </span>
      </span>
      <span className={`${listCss.langCell} ${own.langNone}`}>
        <span className={own.none}>{t('web_admin_access_language_none')}</span>
      </span>
    </>
  )
}
