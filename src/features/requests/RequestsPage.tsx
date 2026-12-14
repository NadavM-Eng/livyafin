// The Request content page (/requests, web only): search Seerr for films and shows and request them here, never on Seerr's own site; with nothing typed it lists "Your requests". Every state of the R-* boards.
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { setParam } from '../../lib/url'
import { useTranslate } from '../common/useTranslate'
import { useSearchParams } from 'react-router'
import { refreshSeerr, useQuota, useSeerrSession } from '../../api/seerr'
import { clearBackdrop } from '../../app/backdrop'
import cal from '../../ui/webLook/webLook.module.css'
import { AccessPanel } from './AccessPanel'
import { KindSwitch, type RequestKind } from './KindSwitch'
import { LinkedRequests } from './LinkedRequests'
import { LoadingRows } from './LoadingRows'
import { quotaText, quotaView } from './quota'
import req from '../common/requests/requests.module.css'
import { SearchField } from '../../ui/web/SearchField'
import { useArrivalFocus } from './useArrivalFocus'
import styles from './RequestsPage.module.css'
import { RequestState } from './RequestState'
import { SetPasswordAction } from '../common/requests/SetPasswordAction'
import { useMaySetPassword } from '../common/requests/useMaySetPassword'
import { ServiceError } from './ServiceError'

const kindFrom = (v: string | null): RequestKind => (v === 'movie' || v === 'tv' ? v : 'all')

/** Typing searches after this pause (R-Controls: "Typing searches after 300 ms"). */
const SEARCH_DEBOUNCE_MS = 300

export default function RequestsPage() {
  const { t } = useTranslate()
  const seerr = useSeerrSession()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(() => params.get('q') ?? '')
  const q = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS)
  const kind = kindFrom(params.get('kind'))
  const inputRef = useRef<HTMLInputElement | null>(null)
  useArrivalFocus(inputRef)

  // the page shows no backdrop: the previous page's picture must not stay behind it
  useEffect(() => clearBackdrop(), [])

  // ?q= follows the settled search and ?kind= the switch; replaced, so Back leaves the page instead of undoing keystrokes
  const urlQ = params.get('q') ?? ''
  useEffect(() => {
    if (urlQ === q) return
    setParam(setParams, 'q', q, { preventScrollReset: true })
    // urlQ is only compared
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, setParams])
  const setKind = (k: RequestKind) => setParam(setParams, 'kind', k === 'all' ? null : k, { preventScrollReset: true })

  const linked = seerr.status === 'linked'
  const f = seerr.flags
  // browse only: no allowance line (board RQ-No-Permission)
  const mayRequest = f.requestMovieEnabled || f.request4kMovieEnabled || f.requestTvEnabled || f.request4kTvEnabled
  const quota = useQuota()
  const line = linked && mayRequest ? quotaText(quotaView(quota.data), t) : null

  return (
    <div className={clsx(cal.cal, req.req, styles.page)} data-requests-page>
      <header className={styles.header}>
        <h1 className={styles.title}>{t('web_request_title')}</h1>
        <div className={styles.searchRow}>
          <SearchField
            value={text}
            onChange={setText}
            label={t('web_request_search_placeholder')}
            width={640}
            className={styles.search}
            inputRef={inputRef}
            data-request-search
          />
          <KindSwitch value={kind} onChange={setKind} />
        </div>
        {line && (
          <p className={styles.quota} data-request-quota>
            {line}
          </p>
        )}
      </header>
      <div className={styles.list}>
        <Body q={q} kind={kind} />
      </div>
    </div>
  )
}

/** What shows under the search field for the person's standing in Seerr (our server's answer). */
function Body({ q, kind }: { q: string; kind: RequestKind }) {
  const { t } = useTranslate()
  const seerr = useSeerrSession()
  const maySetPassword = useMaySetPassword()

  switch (seerr.status) {
    case 'checking':
      return <LoadingRows />
    case 'unavailable':
    case 'error':
      if (seerr.status === 'unavailable' && !seerr.error) return <RequestState icon="info" title={t('web_request_unavailable')} state="unavailable" />
      return <ServiceError onRetry={() => void refreshSeerr()} />
    case 'linked':
      return <LinkedRequests q={q} kind={kind} />
    // nobody signs in to Seerr (docs/spec/auth/seerr-no-sign-in-plan.md): no Seerr account yet, or an account that may not request
    case 'noAccount':
      return <AccessPanel />
    case 'notEligible':
      return (
        <RequestState icon="info" title={t('web_request_access_not_eligible_title')} body={t(maySetPassword ? 'web_request_access_not_eligible_body_pw' : 'web_request_access_not_eligible_body')} state="not-eligible">
          <SetPasswordAction style="cal" />
        </RequestState>
      )
  }
}
