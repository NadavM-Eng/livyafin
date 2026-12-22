import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './ErrorScreen.module.css'
import { isStaleAssetError, reloadForNewRelease } from './staleRelease'

/**
 * Error message page (upstream `ErrorMessage`): title, message and a reload / home action. A lazy page of an older
 * release shows nothing: the page reloads into the new one (staleRelease.ts), decided once when the screen appears. If
 * the page is still here 3 seconds later (the reload was cancelled at a "Leave site?" prompt), the screen shows.
 */
export function ErrorScreen({ error, title }: { error: unknown; title?: string }) {
  const { t } = useTranslation()
  const [reloading] = useState(() => isStaleAssetError(error) && reloadForNewRelease())
  const [stillHere, setStillHere] = useState(false)
  useEffect(() => {
    if (!reloading) return
    const timer = window.setTimeout(() => setStillHere(true), 3000)
    return () => window.clearTimeout(timer)
  }, [reloading])
  if (reloading && !stillHere) return null
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : null
  return (
    <div className={styles.screen} role="alert">
      <h1 className="t-headlineSmall">{title ?? t('web_error_title')}</h1>
      {message && <p className={styles.message}>{message}</p>}
      <div className={styles.actions}>
        <button type="button" data-focusable className={styles.button} onClick={() => window.location.reload()}>
          {t('web_reload')}
        </button>
        <a data-focusable className={styles.button} href="/">
          {t('web_go_home')}
        </a>
      </div>
    </div>
  )
}
