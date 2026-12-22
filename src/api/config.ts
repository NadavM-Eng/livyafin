import { sameAddress } from '../lib/url'
import { useSessionStore } from '../stores/session'

/**
 * Deployment config served at /config.json (public/config.json, default `{}`).
 * - serverUrl: the site's own Jellyfin server. The app is locked to it and skips the server list, unless `otherServers`.
 * - otherServers: people may sign in to other Jellyfin servers too.
 * - serverName: display name fallback until /System/Info/Public answers.
 * - seerrProxyPath: same-origin path that proxies Seerr (default /seerr-proxy).
 * - signup: our server has the sign-up and reset routes (/wh-api/signup; SIGNUP_ENABLED). Open or closed is their answer.
 * - qcPopup: our server passes a new device's Quick Connect on to the person's open pages (/wh-api/qc; QC_POPUP_ENABLED).
 * - qcQr: a QR shown at home carries a short-lived number for one-tap sign-in (/wh-api/qc/qr; QC_ONE_TAP).
 * - seerrServer: our server acts for each viewer in Seerr, so nobody signs in to Seerr (/wh-api/seerr, /wh-api/seerr-access; SEERR_SERVER_MODE).
 * - noPasswordList: our server keeps the list of accounts left without a password (with sign-up or Request content).
 * - settingsDefaults: our server keeps the administrator's default settings and presets (/wh-api/settings; SETTINGS_DEFAULTS_ENABLED).
 * - settingsSync: settings follow each person through their Jellyfin account (SETTINGS_SYNC_ENABLED); off, they stay in the browser.
 */
export interface AppConfig {
  serverUrl?: string
  otherServers?: boolean
  serverName?: string
  seerrProxyPath?: string
  signup?: boolean
  /** The address people reach this site at (SIGNUP_PUBLIC_URL), for links shown to other devices (the Quick Connect QR). */
  publicUrl?: string
  /** Our server has the "Someone wants to sign in as you" routes (/wh-api/qc; QC_POPUP_ENABLED). */
  qcPopup?: boolean
  /** Our server gives a QR shown at home a short-lived number for one-tap sign-in (/wh-api/qc/qr; QC_ONE_TAP). */
  qcQr?: boolean
  /** Our server acts for each viewer in Seerr with the administrator's key (/wh-api/seerr; SEERR_SERVER_MODE). */
  seerrServer?: boolean
  /** Our server keeps the list of accounts left without a password (/wh-api/seerr-access/no-password; with sign-up or Request content). */
  noPasswordList?: boolean
  /** Our server keeps the administrator's default settings and presets (/wh-api/settings; SETTINGS_DEFAULTS_ENABLED). */
  settingsDefaults?: boolean
  /** Settings follow each person through their Jellyfin account, with marks and the row menu (SETTINGS_SYNC_ENABLED). */
  settingsSync?: boolean
}

let config: AppConfig = {}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

export async function loadAppConfig(): Promise<AppConfig> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-cache' })
    if (res.ok) {
      const raw: unknown = await res.json()
      if (raw && typeof raw === 'object') {
        const r = raw as Record<string, unknown>
        const pub = str(r.publicUrl)
        config = {
          serverUrl: str(r.serverUrl),
          otherServers: r.otherServers === true,
          serverName: str(r.serverName),
          seerrProxyPath: str(r.seerrProxyPath),
          signup: r.signup === true,
          publicUrl: pub && /^https?:\/\//i.test(pub) ? pub.replace(/\/+$/, '') : undefined,
          qcPopup: r.qcPopup === true,
          qcQr: r.qcQr === true,
          seerrServer: r.seerrServer === true,
          noPasswordList: r.noPasswordList === true,
          settingsDefaults: r.settingsDefaults === true,
          settingsSync: r.settingsSync === true,
        }
      }
    }
  } catch {
    // no config.json (or invalid): normal multi-server mode
  }
  return config
}

/** The site has its own server (`serverUrl`), and the one signed in to (else picked for sign-in) is at another address. */
export function onOtherServer(): boolean {
  const { current, selectedServerId, servers } = useSessionStore.getState()
  const server = current?.server ?? (selectedServerId ? servers[selectedServerId] : undefined)
  return !!config.serverUrl && !!server && !sameAddress(server.url, config.serverUrl)
}

/** The site has its own server and people may not pick another. */
export const lockedToOwnServer = (): boolean => !!config.serverUrl && !config.otherServers

/** On another server nothing the site adds exists: our server must never receive that server's token. */
export function getAppConfig(): AppConfig {
  return onOtherServer() ? { serverUrl: config.serverUrl, otherServers: config.otherServers } : config
}

/** For tests and the dev tools. */
export function setAppConfig(next: AppConfig) {
  config = next
}
