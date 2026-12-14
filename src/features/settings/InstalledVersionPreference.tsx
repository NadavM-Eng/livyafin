import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { APP_BUILD, APP_NAME, formatBuild } from '../../lib/buildInfo'
import { CLIENT_VERSION, useSession } from '../../api/session'
import { nav, useNav } from '../../app/nav'
import { ClickPreference } from '../../ui/prefs/ClickPreference'
import { UPSTREAM, upstreamLabel } from '../../api/debugInfo'
import styles from './InstalledVersionPreference.module.css'
import { WebButton } from '../../ui/web/WebButton'
import { WebDialog } from '../../ui/web/WebDialog'

const JELLYFIN_URL = 'https://jellyfin.org'

/**
 * Installed version (PreferencesContent.kt:337-350): summary = the version; click opens a scrollable dialog
 * (upstream: release notes from GitHub; the web shows what it is and what it is based on, the server and
 * links); long-press (right-click / touch hold) opens the Debug page.
 */
export function InstalledVersionPreference({ id, title }: { id: string; title: string }) {
  const { t, i18n } = useTranslation()
  const go = useNav()
  const session = useSession()
  const [open, setOpen] = useState(false)
  const text = useRef<HTMLParagraphElement>(null)
  const upstream = upstreamLabel()
  const build = formatBuild(APP_BUILD, i18n.language)
  // the name leads (upstream shows the version alone): the About list is where a person looks for what the app is
  const summary = [`${APP_NAME} ${CLIENT_VERSION}`, build, upstream ? t('web_based_on', { p1: upstream }) : null].filter(Boolean).join(' · ')
  const commitUrl = UPSTREAM.commit ? `${UPSTREAM.repository}/commit/${UPSTREAM.commit}` : UPSTREAM.repository
  return (
    <>
      <ClickPreference
        id={id}
        title={title}
        summary={summary}
        onClick={() => setOpen(true)}
        onLongClick={() => go.debug()}
      />
      {/* ScrollableDialog focuses the dialog, not an entry in it: Up / Down scroll the text (Dialog.tsx) */}
      <WebDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`${APP_NAME} ${CLIENT_VERSION}`}
        label={title}
        size="wide"
        initialFocus={() => text.current?.closest<HTMLElement>('[role="dialog"]')}
        buttons={
          <>
            <WebButton
              kind="text"
              to={nav.license()}
              onClick={(e) => {
                e.preventDefault()
                setOpen(false)
                go.license()
              }}
            >
              {t('license_info')}
            </WebButton>
            <WebButton
              kind="text"
              to={nav.debug()}
              onClick={(e) => {
                e.preventDefault()
                setOpen(false)
                go.debug()
              }}
            >
              {t('show_debug_info')}
            </WebButton>
          </>
        }
      >
        <p ref={text} className={styles.text}>
          {t('web_about_description')}
        </p>
        <dl className={styles.facts}>
          <dt>{t('web_release')}</dt>
          <dd>{build}</dd>
          <dt>{t('web_upstream_version')}</dt>
          <dd>
            <a className={styles.link} href={commitUrl} target="_blank" rel="noreferrer" data-focusable>
              {upstream ? `Wholphin ${upstream}` : 'Wholphin'}
            </a>
          </dd>
          {session && (
            <>
              <dt>{t('web_server')}</dt>
              <dd>
                {session.server.name ?? session.server.url}
                {session.server.version ? ` · Jellyfin ${session.server.version}` : ''}
              </dd>
              <dt>{t('web_server_address')}</dt>
              <dd dir="ltr">{session.server.url}</dd>
            </>
          )}
          <dt>{t('web_license')}</dt>
          <dd>GPL-2.0-only</dd>
        </dl>
        <div className={styles.links}>
          <a className={styles.link} href={UPSTREAM.repository} target="_blank" rel="noreferrer" data-focusable>
            {t('web_upstream_project')}
          </a>
          <a className={styles.link} href={`${UPSTREAM.repository}/releases`} target="_blank" rel="noreferrer" data-focusable>
            {t('web_upstream_releases')}
          </a>
          <a className={styles.link} href={JELLYFIN_URL} target="_blank" rel="noreferrer" data-focusable>
            Jellyfin
          </a>
        </div>
      </WebDialog>
    </>
  )
}
