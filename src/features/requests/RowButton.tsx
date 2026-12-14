// The one button of a row, chosen by its status: Request (a two-item menu when 4K may be asked for too), Choose seasons, Request more seasons, Cancel request, Play, the disabled "Requested" after a press, or a disabled Request with a bubble saying why.
import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../ui/web/WebButton'
import cal from '../../ui/webLook/webLook.module.css'
import { Menu } from '../../ui/web/Menu'
import req from '../common/requests/requests.module.css'
import type { RowAction } from '../common/requests/requestStatus'
import { useRequestsUi } from './requestsUi'
import styles from './RowButton.module.css'
import { LineIcon } from '../../ui/web/LineIcon'

export type RowButtonProps = {
  action: RowAction
  /** Just requested from this page: a disabled "Requested". */
  sent?: boolean
  busy?: boolean
  onRequest: (is4k: boolean) => void
  onSeasons: () => void
  onCancel: () => void
  onPlay: () => void
}

/** A disabled button with our own bubble (never the browser's tooltip) saying why. */
function WithReason({ reason, children }: { reason: string; children: (describedBy: string) => ReactNode }) {
  const id = useId()
  return (
    <span className={styles.reasonWrap}>
      {children(id)}
      <span id={id} role="tooltip" className={styles.reason}>
        {reason}
      </span>
    </span>
  )
}

export function RowButton({ action, sent, busy, onRequest, onSeasons, onCancel, onPlay }: RowButtonProps) {
  const { t } = useTranslation()
  const ui = useRequestsUi()
  // the Request button the 4K menu hangs from, while the menu is open
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null)
  const menu = menuAt != null

  if (sent)
    return (
      <WebButton kind="outline" disabled data-request-action="sent">
        <LineIcon name="check" size={16} strokeWidth={2.4} />
        {t('web_request_requested_btn')}
      </WebButton>
    )

  const blocked = (action === 'request' && ui.blocked.movie) || ((action === 'chooseSeasons' || action === 'requestMore') && ui.blocked.tv) || null
  // browse only (server mode): every Request / Choose seasons button asks for access instead (board RQ-No-Permission)
  if (blocked && ui.askAccess)
    return (
      <WebButton kind="outline" onClick={ui.askAccess} aria-haspopup="dialog" data-request-action="askAccess">
        <LineIcon name="key" size={16} />
        {t('web_request_access_ask')}
      </WebButton>
    )
  if (blocked)
    return (
      <WithReason reason={blocked}>
        {(id) => (
          <WebButton
            kind="outline"
            disabled
            data-request-action={action ?? ''}
            aria-describedby={id}
          >
            {action === 'request' ? <LineIcon name="request" size={16} /> : undefined}
            {action === 'request' ? t('web_request_request') : action === 'chooseSeasons' ? t('web_request_request_show') : t('web_request_request_more')}
          </WebButton>
        )}
      </WithReason>
    )

  switch (action) {
    case 'request': {
      const both = ui.film.normal && ui.film.fourK
      if (!both)
        return (
          <WebButton kind="outline" disabled={busy} onClick={() => onRequest(!ui.film.normal)} data-request-action="request">
            <LineIcon name="request" size={16} />
            {t('web_request_request')}
          </WebButton>
        )
      return (
        <>
          <WebButton
            kind="outline"
            disabled={busy}
            open={menu}
            aria-haspopup="menu"
            onClick={(e) => setMenuAt(menu ? null : e.currentTarget)}
            data-request-action="request"
          >
            <LineIcon name="request" size={16} />
            <span className={styles.withEnd}>
              {t('web_request_request')}
              <LineIcon name={menu ? 'chevronUp' : 'chevronDown'} size={16} />
            </span>
          </WebButton>
          {menuAt && (
            <Menu
              at={menuAt}
              align="end"
              label={t('web_request_request')}
              className={req.req}
              itemMarker="request-menu"
              onClose={() => setMenuAt(null)}
              items={[
                { id: 'normal', label: t('web_request_request'), run: () => onRequest(false) },
                { id: '4k', label: t('web_request_request_4k'), run: () => onRequest(true) },
              ]}
            />
          )}
        </>
      )
    }
    case 'chooseSeasons':
      return (
        <WebButton kind="outline" disabled={busy} onClick={onSeasons} aria-haspopup="dialog" data-request-action="chooseSeasons">
          <span className={styles.withEnd}>
            {t('web_request_request_show')}
            <span className={cal.mirror}>
              <LineIcon name="chevronEnd" size={16} />
            </span>
          </span>
        </WebButton>
      )
    case 'requestMore':
      return (
        <WebButton kind="outline" disabled={busy} onClick={onSeasons} aria-haspopup="dialog" data-request-action="requestMore">
          {t('web_request_request_more')}
        </WebButton>
      )
    case 'cancel':
      return (
        <WebButton kind="outline" disabled={busy} onClick={onCancel} data-request-action="cancel">
          {t('web_request_cancel_request')}
        </WebButton>
      )
    case 'play':
      return (
        <WebButton kind="outline" onClick={onPlay} data-request-action="play">
          <LineIcon name="playFilled" size={16} />
          {t('web_request_play')}
        </WebButton>
      )
    default:
      return null
  }
}

