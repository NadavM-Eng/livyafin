// The plugin actions' dialogs (board S-Plugins), shared by the Installed, Catalogue and plugin pages: install from the official repository, from a third-party one (a tick first), an older version (a warning), the download in progress and "installed: restart now or later", disable, uninstall (with "restart the server now"), and reinstall of the installed version number (remove and restart, then the install dialog once the server is back).
import type { VersionInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { adminKeys } from '../api/keys'
import { useAdminLiveStore } from '../api/liveStore'
import { useCancelInstall, useInstallPlugin, useSetPluginEnabled, useUninstallPlugin } from '../api/plugins'
import { useNowPlaying, usePlugins, useSystemInfo } from '../api/queries'
import { useRestartServer } from '../api/serverActions'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { WebDialog } from '../../../ui/web/WebDialog'
import { CheckBox } from '../../../ui/web/CheckBox'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { PluginIcon } from './PluginIcon'
import styles from './Plugins.module.css'
import { compareVersions, isThirdParty, majorMinor, versionsFor, type PluginEntry } from './pluginsModel'
import { hostOf } from '../../../lib/url'
import { normaliseId } from '../api/ids'

type Pending =
  | { kind: 'install'; entry: PluginEntry; version: VersionInfo }
  | { kind: 'installing'; entry: PluginEntry; version: VersionInfo }
  | { kind: 'disable'; entry: PluginEntry }
  | { kind: 'uninstall'; entry: PluginEntry }
  | { kind: 'reinstall'; entry: PluginEntry; version: VersionInfo }
  | { kind: 'reinstallWait'; entry: PluginEntry; version: VersionInfo; since: number }
  | null

/** How long the reinstall waits for the server to come back without the plugin before it says so. */
const REINSTALL_SLOW_MS = 3 * 60_000

export function usePluginActions(): {
  install: (entry: PluginEntry, version: VersionInfo) => void
  disable: (entry: PluginEntry) => void
  enable: (entry: PluginEntry) => void
  uninstall: (entry: PluginEntry) => void
  reinstall: (entry: PluginEntry, version: VersionInfo) => void
  dialogs: ReactNode
} {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const plugins = usePlugins()
  const playing = useNowPlaying()
  const installM = useInstallPlugin()
  const cancel = useCancelInstall()
  const enabled = useSetPluginEnabled()
  const uninstallM = useUninstallPlugin()
  const restart = useRestartServer()
  const serverVersion = useSystemInfo().data?.Version ?? null
  const [pending, setPending] = useState<Pending>(null)
  const [trust, setTrust] = useState(false)
  const [restartNow, setRestartNow] = useState(false)

  // while a download runs, look at the installed list every two seconds (no setState here: the dialog is derived)
  const installingId = pending?.kind === 'installing' ? pending.entry.id : null
  useEffect(() => {
    if (!installingId) return
    const timer = window.setInterval(() => void qc.invalidateQueries({ queryKey: adminKeys.plugins() }), 2000)
    return () => window.clearInterval(timer)
  }, [installingId, qc])
  const arrived =
    pending?.kind === 'installing' &&
    !installM.isPending &&
    (plugins.data ?? []).some((p) => normaliseId(p.Id) === pending.entry.id && (p.Version === pending.version.version || p.Status === 'Restart'))

  // A reinstall waits for the restart to end with the plugin gone. Until then it is listed as Deleted (Windows keeps its
  // loaded files), or, where its folder could be deleted at once, it is gone before the restart: so only a list read
  // after the server came back counts.
  const backAt = useAdminLiveStore((st) => st.backAt)
  const gone =
    pending?.kind === 'reinstallWait' &&
    backAt != null &&
    backAt > pending.since &&
    plugins.dataUpdatedAt > backAt &&
    !(plugins.data ?? []).some((p) => normaliseId(p.Id) === pending.entry.id)
  const waitingId = pending?.kind === 'reinstallWait' && !gone ? pending.entry.id : null
  useEffect(() => {
    if (!waitingId) return
    const timer = window.setInterval(() => void qc.invalidateQueries({ queryKey: adminKeys.plugins() }), 3000)
    return () => window.clearInterval(timer)
  }, [waitingId, qc])
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!waitingId) return
    const timer = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(timer)
  }, [waitingId])

  const close = () => setPending(null)
  const people = new Set((playing.data ?? []).map((r) => r.userName ?? r.sessionId)).size

  // once the server is back without the plugin, the install dialog (its own question and, for a third-party repository,
  // its tick) takes over from the reinstall's wait; derived, not set, like `arrived`
  const shown: Pending = gone && pending?.kind === 'reinstallWait' ? { kind: 'install', entry: { ...pending.entry, installed: null, update: null, reinstall: null }, version: pending.version } : pending

  let dialogs: ReactNode = null
  if (shown?.kind === 'install') {
    const { entry, version } = shown
    const third = isThirdParty(version.repositoryUrl)
    const older = entry.installed?.Version != null && compareVersions(version.version, entry.installed.Version) < 0
    const line = t('web_admin_plugins_install_line', { p1: entry.owner ?? '?', p2: version.repositoryName ?? '', p3: majorMinor(version.targetAbi) })
    // Jellyfin installs the first build of this number it can run; a repository may list the build for an older Jellyfin first
    const passedOver = versionsFor(entry.pkg ?? undefined, serverVersion).find((v) => compareVersions(v.version, version.version) === 0)?.passedOverAbi ?? null
    const go = () => {
      setPending({ kind: 'installing', entry, version })
      installM.mutate({ name: entry.pkg?.name ?? entry.name, guid: entry.id, version: version.version ?? '', repositoryUrl: version.repositoryUrl }, { onError: close })
    }
    dialogs = (
      <WebDialog
        open
        onClose={close}
        title={t(third ? 'web_admin_plugins_install_third_title' : older ? 'web_admin_plugins_install_older_title' : 'web_admin_plugins_install_title', { p1: entry.name, p2: version.version })}
        icon={third || older ? 'warn' : undefined}
        marker="admin-plugin-install"
        buttons={
          <>
            <WebButton kind="text" onClick={close}>
              {t('web_admin_kit_cancel')}
            </WebButton>
            <WebButton kind={third ? 'danger' : 'primary'} disabled={third && !trust} onClick={go} data-admin-plugin-install-go>
              {t(third ? 'web_admin_plugins_install_anyway' : older ? 'web_admin_plugins_install_version' : 'web_admin_plugins_install', { p1: version.version })}
            </WebButton>
          </>
        }
      >
        <div className={styles.installHead}>
          <PluginIcon id={entry.id} name={entry.name} image={entry.pkg?.imageUrl} />
          <span>
            <strong>
              {entry.name} {version.version}
            </strong>
            <span className={styles.muted}>{line}</span>
          </span>
        </div>
        <p className={styles.dialogText}>
          {third
            ? t('web_admin_plugins_install_third_body')
            : older
              ? t('web_admin_plugins_install_older_body', { p1: entry.installed?.Version ?? '', p2: entry.update?.version ?? entry.installed?.Version ?? '' })
              : t('web_admin_plugins_install_body')}
        </p>
        {passedOver && (
          <p className={styles.warnLine} data-admin-plugin-passed-over>
            <LineIcon name="warn" size={16} />
            {t('web_admin_plugins_passed_over', { p1: majorMinor(version.targetAbi), p2: majorMinor(passedOver) })}
          </p>
        )}
        {third && (
          <CheckBox checked={trust} onChange={setTrust} marker="trust">
            {t('web_admin_plugins_trust', { p1: version.repositoryName ?? '' })}
          </CheckBox>
        )}
      </WebDialog>
    )
  } else if (pending?.kind === 'installing' && !arrived) {
    const host = hostOf(pending.version.sourceUrl ?? '')
    dialogs = (
      <WebDialog
        open
        onClose={close}
        title={t('web_admin_plugins_installing', { p1: pending.entry.name })}
        busy
        marker="admin-plugin-installing"
        buttons={
          <WebButton
            kind="text"
            onClick={() =>
              cancel.mutate(pending.entry.id, {
                onSuccess: () => {
                  close()
                  notice(t('web_admin_plugins_install_cancelled'), { kind: 'info' })
                },
              })
            }
          >
            {t('web_admin_plugins_cancel_install')}
          </WebButton>
        }
      >
        <p className={styles.installing} role="status">
          <span className={styles.spin} aria-hidden="true" />
          {host ? t('web_admin_plugins_downloading_from', { p1: host }) : t('web_admin_plugins_downloading')}
        </p>
        <span className={styles.indeterminate} aria-hidden="true" />
      </WebDialog>
    )
  } else if (pending?.kind === 'installing' && arrived) {
    dialogs = (
      <WebDialog
        open
        onClose={close}
        title={t('web_admin_plugins_installed_title', { p1: pending.entry.name })}
        icon="info"
        marker="admin-plugin-installed"
        buttons={
          <>
            <WebButton kind="text" onClick={close}>
              {t('web_admin_plugins_later')}
            </WebButton>
            <WebButton
              kind="primary"
              onClick={() => {
                close()
                restart.mutate()
              }}
              data-admin-plugin-restart-now
            >
              {t('web_admin_shell_restart_now')}
            </WebButton>
          </>
        }
      >
        <p className={styles.dialogText}>{people > 0 ? t('web_admin_plugins_installed_body_playing', { count: people }) : t('web_admin_plugins_installed_body')}</p>
      </WebDialog>
    )
  } else if (pending?.kind === 'disable') {
    const e = pending.entry
    dialogs = (
      <Confirm
        open
        // the plugin stops for everyone: a stray Enter must not (starts on Cancel)
        tone="danger"
        title={t('web_admin_plugins_disable_title', { p1: e.name })}
        body={t('web_admin_plugins_disable_body')}
        confirmLabel={t('web_admin_plugins_disable')}
        busy={enabled.isPending}
        onCancel={close}
        onConfirm={() => enabled.mutate({ id: e.id, version: e.installed?.Version ?? '', enabled: false }, { onSuccess: () => (close(), notice(t('web_admin_plugins_disabled_note', { p1: e.name }))) })}
        marker="admin-plugin-disable"
      />
    )
  } else if (pending?.kind === 'uninstall') {
    const e = pending.entry
    dialogs = (
      <Confirm
        open
        tone="danger"
        title={t('web_admin_plugins_uninstall_title', { p1: e.name })}
        body={t('web_admin_plugins_uninstall_body')}
        confirmLabel={t('web_admin_plugins_uninstall')}
        busy={uninstallM.isPending}
        onCancel={close}
        onConfirm={() =>
          uninstallM.mutate(
            { id: e.id, version: e.installed?.Version ?? '' },
            {
              onSuccess: () => {
                close()
                notice(t('web_admin_plugins_uninstalled', { p1: e.name }))
                if (restartNow) restart.mutate()
              },
            },
          )
        }
        marker="admin-plugin-uninstall"
      >
        <CheckBox checked={restartNow} onChange={setRestartNow} marker="restart-now">
          {t('web_admin_plugins_restart_now_check')}
        </CheckBox>
      </Confirm>
    )
  } else if (pending?.kind === 'reinstall') {
    const { entry, version } = pending
    dialogs = (
      <Confirm
        open
        tone="danger"
        title={t('web_admin_plugins_reinstall_title', { p1: entry.name, p2: version.version })}
        body={`${t('web_admin_plugins_reinstall_body', { p1: entry.name, p2: version.version, p3: majorMinor(version.targetAbi) })}${people > 0 ? ` ${t('web_admin_plugins_reinstall_playing', { count: people })}` : ''}`}
        confirmLabel={t('web_admin_plugins_reinstall_go')}
        busy={uninstallM.isPending}
        onCancel={close}
        onConfirm={() =>
          uninstallM.mutate(
            { id: entry.id, version: entry.installed?.Version ?? '' },
            {
              onSuccess: () => {
                setPending({ kind: 'reinstallWait', entry, version, since: Date.now() })
                restart.mutate()
              },
            },
          )
        }
        marker="admin-plugin-reinstall-ask"
      />
    )
  } else if (pending?.kind === 'reinstallWait') {
    const { entry, version } = pending
    dialogs = (
      <WebDialog
        open
        onClose={close}
        title={t('web_admin_plugins_reinstalling', { p1: entry.name })}
        marker="admin-plugin-reinstalling"
        buttons={
          <WebButton kind="text" onClick={close}>
            {t('web_admin_plugins_close')}
          </WebButton>
        }
      >
        <p className={styles.installing} role="status">
          <span className={styles.spin} aria-hidden="true" />
          {t('web_admin_plugins_reinstall_waiting', { p1: entry.name, p2: version.version })}
        </p>
        {now - pending.since > REINSTALL_SLOW_MS && <p className={styles.dialogText}>{t('web_admin_plugins_reinstall_slow', { p1: entry.name })}</p>}
      </WebDialog>
    )
  }

  return {
    install: (entry, version) => {
      setTrust(false)
      setPending({ kind: 'install', entry, version })
    },
    disable: (entry) => setPending({ kind: 'disable', entry }),
    enable: (entry) => enabled.mutate({ id: entry.id, version: entry.installed?.Version ?? '', enabled: true }, { onSuccess: () => notice(t('web_admin_plugins_enabled_note', { p1: entry.name })) }),
    uninstall: (entry) => {
      setRestartNow(false)
      setPending({ kind: 'uninstall', entry })
    },
    reinstall: (entry, version) => {
      setTrust(false)
      setPending({ kind: 'reinstall', entry, version })
    },
    dialogs,
  }
}
