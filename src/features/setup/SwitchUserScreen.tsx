import clsx from 'clsx'
import { useRef, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { getAppConfig, lockedToOwnServer, onOtherServer } from '../../api/config'
import { useQuickConnectEnabled } from '../../api/hooks/useQuickConnectEnabled'
import { getUserImageUrl } from '../../api/images'
import { clearSelectedServer, needsPin, type SavedUser } from '../../api/session'
import { signupAvailable } from '../../api/signup'
import { LoadingScreen } from '../../app/LoadingScreen'
import { nav } from '../../app/nav'
import { isolate } from '../../lib/bidi'
import { classifyServerVersion, serverSupportedMessage } from '../../lib/serverVersion'
import { hostOf } from '../../lib/url'
import { useSessionStore } from '../../stores/session'
import { CircularProgress, contextMenuPoint, ErrorMessage, menuFrom, type MenuAt } from '../../ui'
import { WebButton } from '../../ui/web/WebButton'
import { CalmNotice } from './CalmNotice'
import { NameFilter } from './NameFilter'
import { PasswordPanel } from './PasswordPanel'
import { PeopleGrid } from './PeopleGrid'
import { PersonCircle } from './PersonCircle'
import { RequestCard } from './RequestCard'
import setup from './setup.module.css'
import { peopleListError } from './setupHelpers'
import { SignInDialogs } from './SignInDialogs'
import { signInMenuItems } from './signInMenuItems'
import { asksForSecret, COUNT_FROM, FEW_MAX, FILTER_FROM, filterPeople, type SignInPerson } from './signInPeople'
import { readStoredRequest } from './signupStore'
import { requestCardShows } from './signupView'
import styles from './SwitchUserScreen.module.css'
import { useRequestStatus, useSignupInfo } from './useSignupQueries'
import { useSetupServer } from './useSetupServer'
import { useSignInFocus } from './useSignInFocus'
import { useSignInPeople } from './useSignInPeople'
import { useSignInPress } from './useSignInPress'
import { useSignInRoute, type LoginRequest } from './useSignInRoute'
import { useStillWaiting } from './useStillWaiting'
import { useTypeToFind } from './useTypeToFind'
import { Wordmark } from './Wordmark'
import { LineIcon } from '../../ui/web/LineIcon'

/**
 * "Who's watching?" (the owner's revised design A, boards SI-*; upstream SwitchUserContent + UserList +
 * SwitchUserViewModel): a circle per person (saved users of this browser plus the server's public users), a press
 * signs in, opens the password panel under the person's row, or asks for the PIN; "Another account", Create an
 * account, Quick Connect, Change server, the server-version message, and the PIN / Quick Connect dialogs.
 * `login` set = the /setup/login route: the same screen with the password panel (or the Quick Connect dialog) open.
 * What the address opens is useSignInRoute's, a press useSignInPress's, focus useSignInFocus's; this draws.
 */
export function SwitchUserScreen({ login }: { login: LoginRequest | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { server, presetPending, presetError, retry } = useSetupServer()
  const current = useSessionStore((s) => s.current)
  const signedOut = useSessionStore((s) => s.signedOut)
  const { people, query: usersQuery } = useSignInPeople(server)
  const [protectUser, setProtectUser] = useState<SavedUser | null>(null)
  const [menu, setMenu] = useState<{ user: SignInPerson; point: MenuAt | null } | null>(null)
  const [filter, setFilter] = useState('')
  const [soon, setSoon] = useState(false)
  const column = useRef<HTMLDivElement>(null)
  const filterRef = useRef<HTMLInputElement>(null)
  const createRef = useRef<HTMLButtonElement>(null)
  const signupInfo = useSignupInfo()
  // the request this browser waits on (sign-up or reset), read once per visit to the page
  const [storedRequest] = useState(() => (signupAvailable() ? readStoredRequest() : null))
  // the same query as the card's: while the card shows, it takes the place of "Create an account" (flow test G07)
  const requestStatus = useRequestStatus(storedRequest?.ticket ?? null)
  const requestShows = requestCardShows(!!storedRequest, requestStatus.data, requestStatus.isError)

  const qcEnabled = useQuickConnectEnabled(server, 30_000)
  const visible = filterPeople(people, filter)
  const route = useSignInRoute({
    login,
    rawNext: params.get('next'),
    people,
    visible,
    quickConnect: qcEnabled.data,
    quickConnectPending: qcEnabled.isPending,
    beforeOpen: () => {
      setProtectUser(null)
      setMenu(null)
      setSoon(false)
    },
  })
  const { press, switchTo } = useSignInPress(server, route)
  const { next, selected, panelPerson } = route

  const loaded = usersQuery.isSuccess
  const listSlow = useStillWaiting(usersQuery.isPending, 3000)
  const refocusFirst = useSignInFocus({
    column,
    loaded,
    loginOpen: !!login,
    panelOpen: route.panelOpen,
    panelPersonId: panelPerson?.id ?? null,
    soon,
    create: createRef,
  })

  const dialogOpen = route.quickConnectOpen || !!route.pinUser || !!protectUser || menu?.point === null
  const showFilter = loaded && people.length >= FILTER_FROM

  useTypeToFind(showFilter && !login && !dialogOpen && !soon, (ch) => {
    setFilter((q) => q + ch)
    const input = filterRef.current
    input?.focus({ preventScroll: true })
    requestAnimationFrame(() => input?.setSelectionRange(input.value.length, input.value.length))
  })

  if (presetPending) return <LoadingScreen />
  if (presetError) {
    return (
      <div className={setup.errorBlock} style={{ minHeight: '100dvh', justifyContent: 'center' }}>
        <ErrorMessage title={t('web_error_title')} message={t('web_preset_server_unreachable', { p1: getAppConfig().serverUrl })} />
        <WebButton kind="default" onClick={retry}>{t('retry')}</WebButton>
      </div>
    )
  }
  if (!server) return <Navigate to={nav.servers(next)} replace />

  const version = usersQuery.data?.version
  const message = loaded ? serverSupportedMessage(t, classifyServerVersion(version, 'UNKNOWN'), version) : null
  const host = hostOf(server.url)
  const few = people.length + 1 <= FEW_MAX
  const other = onOtherServer()
  const anyoneOpen = selected != null

  const cells: ReactElement[] = visible.map((u, i) => (
    <PersonCircle
      key={u.id}
      id={u.id}
      name={u.name ?? u.id}
      imageSrc={u.imageTag ? getUserImageUrl(server.url, u.id, u.imageTag) : null}
      locked={asksForSecret(u)}
      lockedLabel={u.saved && needsPin(u.saved) ? t('web_login_needs_pin') : t('web_login_needs_password')}
      selected={selected === i}
      dimmed={anyoneOpen && selected !== i}
      onClick={() => press(u)}
      // Web: the menu (and its "more" button on touch screens) for people saved in this browser, and for anyone with a
      // password ("Forgot password?", board FP-Entry); for the rest it would hold "Switch user" alone, the same as a press.
      // On a PC it drops from the button, or opens at the pointer; after a finger, the centered window (owner, d15).
      onContextMenu={
        u.saved || !u.noPassword
          ? (e) => {
              e.preventDefault()
              setMenu({ user: u, point: contextMenuPoint(e) ?? menuFrom(e.currentTarget) })
            }
          : undefined
      }
      onMore={u.saved || !u.noPassword ? (button) => setMenu({ user: u, point: menuFrom(button) }) : undefined}
      moreLabel={t('more')}
      surfaceProps={{
        'data-testid': 'user-card',
        'data-user-id': u.id,
        'data-user-name': u.name ?? u.id,
        'data-known': !!u.saved,
        'data-current': (!!current && current.server.id === server.id && current.user.id === u.id) || undefined,
        // the first arrow key with nothing focused lands on the circles, not on "Change server" above them
        'data-focus-default': i === 0 || undefined,
      }}
    />
  ))
  cells.push(
    <PersonCircle
      key="+"
      variant="add"
      name={t('web_login_another')}
      selected={selected === visible.length}
      dimmed={anyoneOpen && selected !== visible.length}
      onClick={() => (selected === visible.length ? route.closeLogin() : route.openPanel(''))}
      surfaceProps={{ 'data-testid': 'add-user', 'data-focus-default': visible.length === 0 || undefined }}
    />,
  )

  const panel =
    route.panelOpen && login ? (
      <PasswordPanel
        key={panelPerson?.id ?? `+${login.username}`}
        server={server}
        name={panelPerson ? (panelPerson.name ?? panelPerson.id) : null}
        personId={panelPerson?.id}
        initialUsername={panelPerson ? undefined : login.username}
        requireLogin={panelPerson?.saved?.requireLogin}
        onBack={route.closeLogin}
        onSuccess={route.finish}
      />
    ) : null

  return (
    <>
      <div className={clsx(styles.page, dialogOpen && styles.dimmed)} aria-hidden={dialogOpen || undefined} data-who-is-watching>
        <Wordmark />
        <div ref={column} className={clsx(styles.column, few && styles.few)}>
          <header className={styles.header}>
            <h1 className={styles.title}>{t('web_login_whos_watching')}</h1>
            <p className={styles.serverLine}>
              <LineIcon name="server" size={16} className={styles.serverIcon} />
              <bdi>{server.name ?? host}</bdi>
              {server.name && (
                <>
                  {/* a server picks its own name: on any but the site's own, phones show the address too */}
                  <span aria-hidden className={other ? undefined : styles.address}>
                    ·
                  </span>
                  <bdi dir="ltr" className={other ? undefined : styles.address}>
                    {host}
                  </bdi>
                </>
              )}
              {/* phones: one line "server · N people · Change server" (board SI-Phone-28, flow test F15) */}
              {loaded && people.length >= COUNT_FROM && (
                <>
                  <span aria-hidden className={styles.phoneOnly}>
                    ·
                  </span>
                  <span className={styles.phoneOnly}>{t('web_login_people_count', { count: people.length })}</span>
                </>
              )}
              {!lockedToOwnServer() && (
                <>
                  <span aria-hidden className={styles.phoneOnly}>
                    ·
                  </span>
                  <WebButton
                    kind="text"
                    onClick={() => {
                      clearSelectedServer()
                      void navigate(nav.servers(next))
                    }}
                    data-change-server
                  >
                    {t('web_login_change_server')}
                  </WebButton>
                </>
              )}
            </p>
            {loaded && people.length >= COUNT_FROM && (
              <p className={styles.count}>{t('web_login_people_count', { count: people.length })}</p>
            )}
          </header>
          {/* The server ended someone's sign-in (revoked, or the account disabled): one calm notice that stays until OK or
              the next sign-in, instead of a toast gone before anyone reads it (flow test F05, G03) */}
          {signedOut && signedOut.serverId === server.id && (
            <CalmNotice
              title={t('web_signed_out_title')}
              body={signedOut.name ? t('web_signed_out_body', { name: isolate(signedOut.name) }) : t('web_signed_out_body_anon')}
              onClose={() => useSessionStore.setState({ signedOut: null })}
              data-signed-out
            />
          )}
          {/* Web: a busy Jellyfin (a library scan) can take 20 s for the list. The page waits, says so after a moment, and
              keeps this device's saved people, "Another account" and Quick Connect usable meanwhile. */}
          {usersQuery.isPending ? (
            <div className={styles.listStatus} role="status">
              <CircularProgress size={24} label={t('loading')} />
              {listSlow && <span>{t('web_login_busy')}</span>}
            </div>
          ) : usersQuery.isError ? (
            <div className={setup.errorBlock}>
              <ErrorMessage title={peopleListError(t, usersQuery.error)} />
              <WebButton kind="default" onClick={() => void usersQuery.refetch()}>{t('retry')}</WebButton>
            </div>
          ) : null}
          {!loaded ? (
            <PeopleGrid cells={cells} selected={selected} panel={panel} few={few} />
          ) : (
            <>
              {showFilter && (
                <NameFilter
                  ref={filterRef}
                  value={filter}
                  onChange={(q) => {
                    setFilter(q)
                    // the open panel may belong to someone the new text hides
                    if (login) route.closeLogin()
                  }}
                />
              )}
              {filter.trim() && !visible.length && (
                <p className={styles.noMatch} role="status">
                  {t('web_login_no_match', { q: isolate(filter.trim()) })}
                </p>
              )}
              <PeopleGrid cells={cells} selected={selected} panel={panel} few={few} />
            </>
          )}
          {/* "Coming soon" takes the buttons' place while it shows (board SI-Desktop-Soon, flow test F08) */}
          <div className={styles.foot} hidden={soon}>
            {/* Without sign-up routes on this server: "Coming soon". With them: the form while open, no button while
                closed (board SU-Closed). */}
            {!requestShows && !other && (!signupAvailable() || signupInfo.data?.open === true) && (
              <WebButton
                kind="outline"
                ref={createRef}
                open={soon}
                onClick={() => {
                  if (!signupAvailable()) setSoon(true)
                  else void navigate(nav.signup())
                }}
                data-create-account
              >
                <LineIcon name="userPlus" size={18} />
                {t('web_login_create')}
              </WebButton>
            )}
            {qcEnabled.data === true && (
              <WebButton kind="outline" onClick={() => route.openLogin('', false)} data-quick-connect>
                <LineIcon name="qr" size={18} />
                {t('quick_connect')}
              </WebButton>
            )}
          </div>
          {soon && (
            <CalmNotice
              title={t('web_login_create_soon_title')}
              body={t('web_login_create_soon_body')}
              onClose={() => setSoon(false)}
              takeFocus
              data-signup-soon
            />
          )}
          {storedRequest && <RequestCard stored={storedRequest} />}
        </div>
        <p className={styles.message} role={message ? 'alert' : undefined}>
          {message}
        </p>
      </div>
      <SignInDialogs
        server={server}
        route={route}
        menu={
          menu && {
            title: menu.user.name ?? menu.user.id,
            items: signInMenuItems(t, server, menu.user, {
              onSwitch: () => press(menu.user),
              onForgot: () => void navigate(nav.reset(menu.user.name ?? '', menu.user.id)),
              onProtect: setProtectUser,
              onGone: refocusFirst,
            }),
            point: menu.point,
          }
        }
        onMenuClose={() => setMenu(null)}
        protectUser={protectUser}
        onProtectClose={() => setProtectUser(null)}
        onPinMatch={switchTo}
      />
    </>
  )
}
