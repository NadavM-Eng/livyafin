// The notice after a request (Request content, Discover, the Calendar), at the bottom start for 5 seconds: 'Requested "The Harbor at Night".' with Undo while the request waits, or the failure with Try again; above an open phone sheet.
import { observeResize } from '../../../ui/lib/observeResize'
import clsx from 'clsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { dp } from '../../../theme/scale'
import { WebButton } from '../../../ui/web/WebButton'
import cal from '../../../ui/webLook/webLook.module.css'
import req from './requests.module.css'
import styles from './RequestNotice.module.css'
import type { Notice, RequestFlow } from './useRequestFlow'
import { LineIcon } from '../../../ui/web/LineIcon'

/** R-Film: "a notice offers Undo for 5 seconds". */
export const REQUEST_NOTICE_MS = 5000
/** A refusal has a reason to read and nothing to press: it stays longer. */
export const REFUSAL_NOTICE_MS = 10000

const REFUSAL_KEY = { exists: 'web_request_refused_exists', listed: 'web_request_refused_listed' } as const

type NoticeBoxProps = {
  notice: Notice
  onUndo: () => void
  onDismiss: () => void
  above?: HTMLElement | null
}

/** Distance of the notice's bottom from the window's bottom so it clears `sheet`, kept 8 from the window's top. */
function liftOver(sheet: HTMLElement, notice: HTMLElement | null): number {
  const lift = window.innerHeight - sheet.getBoundingClientRect().top + dp(8)
  const room = window.innerHeight - (notice?.offsetHeight ?? 0) - dp(8)
  return Math.max(0, Math.min(lift, room))
}

/** The flow's notice, while it has one. `above`: an open bottom sheet (phones) the notice must not cover: it then sits 8 above the sheet's top. */
export function RequestNotice({ flow, above }: { flow: RequestFlow; above?: HTMLElement | null }) {
  return flow.notice && <NoticeBox notice={flow.notice} onUndo={() => void flow.undo()} onDismiss={flow.dismissNotice} above={above} />
}

function NoticeBox({ notice, onUndo, onDismiss, above }: NoticeBoxProps) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  // the lift measured for one sheet; it no longer applies once that sheet is gone
  const [lift, setLift] = useState<{ sheet: HTMLElement; bottom: number } | null>(null)
  const sheet = above?.closest<HTMLElement>('[role="dialog"]') ?? above ?? null
  const bottom = sheet && lift?.sheet === sheet ? lift.bottom : null
  // the Calendar's spec "Notice on the phone": never over the sheet's buttons (sweep 2026-12-08 #9)
  useLayoutEffect(() => {
    if (!sheet) return
    const measure = () => {
      const b = liftOver(sheet, box.current)
      setLift((p) => (p?.sheet === sheet && p.bottom === b ? p : { sheet, bottom: b }))
    }
    measure()
    const stop = observeResize(sheet, measure)
    window.addEventListener('resize', measure)
    return () => {
      stop()
      window.removeEventListener('resize', measure)
    }
  }, [sheet])
  const done = notice.kind === 'done'
  const reason = notice.kind === 'failed' ? (notice.reason ?? null) : null
  useEffect(() => {
    const id = window.setTimeout(onDismiss, reason ? REFUSAL_NOTICE_MS : REQUEST_NOTICE_MS)
    return () => window.clearTimeout(id)
  }, [onDismiss, notice, reason])
  // the title is an isolate inside the sentence (it may be in the other script)
  const [before, after] = t(done ? 'web_request_done_toast' : reason ? 'web_request_refused_toast' : 'web_request_failed_toast', { title: '\u0000' }).split('\u0000')
  return createPortal(
    <div
      ref={box}
      className={clsx(cal.cal, req.req, styles.notice, !done && styles.failed)}
      role="status"
      data-request-notice={notice.kind}
      style={bottom != null ? { bottom } : undefined}
    >
      <span className={styles.mark}>{done ? <LineIcon name="check" size={18} strokeWidth={2.4} /> : <LineIcon name="warn" size={18} />}</span>
      <span className={styles.text}>
        {before}
        <bdi>{notice.title}</bdi>
        {after}
        {reason && (
          <span className={styles.reason} data-request-refusal={reason}>
            {t(REFUSAL_KEY[reason])}
          </span>
        )}
      </span>
      {done ? (
        notice.canUndo && (
          <WebButton kind="outline" size={32} onClick={onUndo} data-request-undo>
            {t('web_request_undo')}
          </WebButton>
        )
      ) : reason ? null : (
        <WebButton
          kind="outline"
          size={32}
          onClick={() => {
            onDismiss()
            notice.retry()
          }}
          data-request-retry
        >
          {t('web_request_try_again')}
        </WebButton>
      )}
    </div>,
    document.body,
  )
}
