import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import { useTitleSearch } from '../../api/seerr'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { setParam } from '../../lib/url'
import { SearchField } from '../../ui'
import { DiscoverCardGrid } from './DiscoverCardGrid'
import { clearBackdrop } from '../../app/backdrop'
import styles from './DiscoverSearchTab.module.css'
import { itemDestinationHref } from '../common/requests/links'

/** Upstream debounce before searching while typing. */
const DEBOUNCE_MS = 750

/**
 * Tab 3 "Search" (`DiscoverSearchPage`): debounced 750 ms, Enter searches at once; the same query is not
 * re-run, a blank query resets. Movies and TV only. The query lives in the URL (`?q=`) so it survives Back.
 */
export function DiscoverSearchTab() {
  const { t } = useTranslation()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const committed = params.get('q') ?? ''
  const [text, setText] = useState(committed)
  useEffect(() => clearBackdrop(), [])

  const commit = (q: string) => {
    if (q === committed) return
    setParam(setParams, 'q', q)
  }

  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  })
  const settled = useDebouncedValue(text, DEBOUNCE_MS)
  useEffect(() => commitRef.current(settled), [settled])

  const results = useTitleSearch(committed)
  // Upstream `SearchCombinedResults`: "Results" placeholder with "Searching…", the error message in the error
  // colour, or "No results"; otherwise the "Results" title above the grid (`SearchGrid`).
  const placeholder = (message: string, error = false) => (
    <section className={styles.placeholder} aria-live="polite">
      <h2 className={styles.resultsTitle}>{t('results')}</h2>
      <p className={error ? styles.messageError : styles.message} dir="auto">
        {message}
      </p>
    </section>
  )
  let body
  if (!committed.trim()) body = null
  else if (results.isPending) body = placeholder(t('searching'))
  else if (results.isError) body = placeholder(results.error.message || t('web_seerr_error_occurred'), true)
  else if (results.data.length === 0) body = placeholder(t('no_results'))
  else {
    const list = results.data
    body = (
      <section className={styles.results}>
        <h2 className={styles.resultsTitle}>{t('results')}</h2>
        <DiscoverCardGrid items={list} hrefOf={itemDestinationHref} restoreKey={`discover-search-${location.key}`} />
      </section>
    )
  }

  return (
    <div className={styles.root}>
      <div className={styles.field}>
        <SearchField
          value={text}
          onChange={setText}
          onSearch={(q) => commit(q)}
          label={t('search')}
          placeholder={t('search')}
          autoFocus={!committed}
        />
      </div>
      {body}
    </div>
  )
}
