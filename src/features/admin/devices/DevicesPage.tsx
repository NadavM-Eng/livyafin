// Devices and activity › Devices (boards P-Devices, P-CleanDevices): four tiles, one flat table of every device sorted by last use with search, person and app filters, rename and remove on each row, "Clean up old devices", and signing out every other device.
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { setParam } from '../../../lib/url'
import { nav } from '../../../app/nav'
import { copyWithNotice } from '../ui/notices'
import { getDeviceId } from '../../../api/session'
import { Confirm } from '../../../ui/web/Confirm'
import { useDeviceList } from '../api/activity'
import { useSessions } from '../api/queries'
import { useStatsUsers } from '../api/statsQueries'
import { isForbiddenError } from '../shell/gate'
import { WebButton } from '../../../ui/web/WebButton'
import { adminWhen } from '../ui/adminWhen'
import { AdminForbidden } from '../ui/AdminForbidden'
import { Avatar } from '../ui/Avatar'
import { DangerStrip } from '../ui/DangerStrip'
import { LineIcon } from '../../../ui/web/LineIcon'
import { DashPage } from '../ui/PageBar'
import { Panel } from '../ui/Panel'
import { Select } from '../../../ui/web/Select'
import { StatTile, StatTiles, TileIcon } from '../ui/StatTile'
import { ColumnsMenu } from '../ui/ColumnsMenu'
import { DataTable, useDataTable, useSortedRows, type TableColumn } from '../ui/DataTable'
import { RowMenu, rowMenuKeys, useRowContextMenu, type RowMenuItem } from '../../../ui/web/RowMenu'
import { CleanDevicesDialog, RenameDeviceDialog } from './DeviceDialogs'
import { removeDeviceBody, reportRemoval, useRemoveDevices } from './deviceMutations'
import tableCss from '../ui/tableTools.module.css'
import styles from './Devices.module.css'
import { DevicesBar } from './DevicesBar'
import { byShow, filterDevices, isRecent, isStale, peopleOnDevice, readDeviceShow, STALE_DAYS, toDeviceRows, type DeviceRow, type DeviceShow } from './devicesModel'
import { useNow } from '../../../lib/useNow'
import { normaliseId } from '../api/ids'
import { BlockEmpty } from '../ui/BlockStates'
import { blockState } from '../ui/blockState'
import { shortNumber } from '../ui/shortNumber'
import { SearchField } from '../../../ui/web/SearchField'
import { useShown } from '../ui/useShown'

/** Rows shown at first and added by "Show more". */
const DEVICES_PAGE = 30

export default function DevicesPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const devices = useDeviceList()
  const sessions = useSessions()
  const users = useStatsUsers()
  const now = useNow(30_000)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const shown = useShown(DEVICES_PAGE)
  const [renaming, setRenaming] = useState<DeviceRow | null>(null)
  const [removing, setRemoving] = useState<DeviceRow | null>(null)
  const [cleaning, setCleaning] = useState(false)
  const [signOutAll, setSignOutAll] = useState(false)
  const remove = useRemoveDevices()
  const own = getDeviceId()
  const go = useNavigate()
  const context = useRowContextMenu(t('web_admin_devices_row_menu'))
  /** The row's actions, in its ⋮ menu and on a right-click (K-Popups). */
  const menuItems = useCallback(
    (r: DeviceRow): RowMenuItem[] => [
      { id: 'open', label: t('web_admin_devices_menu_open', { p1: r.name }), icon: 'open', shortcut: 'Enter', run: () => void go(nav.admin.device(r.id)) },
      ...(r.own ? [] : [{ id: 'rename', label: t('web_admin_devices_rename'), icon: 'edit' as const, shortcut: 'F2', run: () => setRenaming(r) }]),
      {
        id: 'copy',
        label: t('web_admin_devices_menu_copy_id'),
        icon: 'copy',
        run: () => copyWithNotice(r.id, t('web_admin_devices_id_copied')),
      },
      ...(r.own ? [] : [{ id: 'remove', label: t('web_admin_devices_menu_remove'), icon: 'trash' as const, shortcut: 'Del', danger: true, run: () => setRemoving(r) }]),
    ],
    [t, go],
  )
  const userId = normaliseId(params.get('user'))
  const app = params.get('app') || null

  const rows = useMemo(() => toDeviceRows(devices.data ?? [], sessions.data, own), [devices.data, sessions.data, own])
  const show = readDeviceShow(params.get('show'))
  const list = useMemo(() => byShow(filterDevices(rows, query, userId, app), show, now), [rows, query, userId, app, show, now])
  const apps = useMemo(() => [...new Set(rows.map((r) => r.app).filter(Boolean))].sort(), [rows])
  const columns = useMemo((): TableColumn<DeviceRow>[] => {
    const ago = (ms: number) => adminWhen(ms, now, lang)
    return [
      {
        id: 'device',
        header: t('web_admin_devices_col_device'),
        width: 220,
        sortValue: (r) => r.name,
        cell: (r) => (
          <Link to={nav.admin.device(r.id)} className={styles.devLink} aria-label={t('web_admin_devices_open', { p1: r.name })} data-focusable dir="auto">
            {r.name}
          </Link>
        ),
      },
      { id: 'app', header: t('web_admin_devices_col_app'), width: 200, sortValue: (r) => r.app, cell: (r) => <span className={styles.muted}>{r.app}</span> },
      { id: 'version', header: t('web_admin_devices_col_version'), width: 110, sortValue: (r) => r.version, cell: (r) => <span className={styles.muted}>{r.version}</span> },
      {
        id: 'person',
        header: t('web_admin_devices_col_person'),
        width: 180,
        sortValue: (r) => r.userName,
        cell: (r) =>
          r.userName ? (
            <span className={styles.person}>
              <Avatar name={r.userName} id={r.userId ?? r.userName} size={24} />
              <span dir="auto">{r.userName}</span>
            </span>
          ) : null,
      },
      {
        id: 'used',
        header: t('web_admin_devices_col_last_used'),
        width: 160,
        firstDesc: true,
        // in use now sorts as the newest
        sortValue: (r) => (r.active ? Number.MAX_SAFE_INTEGER : r.lastUsed || null),
        cell: (r) =>
          r.active ? (
            <span className={styles.active}>
              <span className={styles.activeDot} aria-hidden="true" />
              {t('web_admin_devices_active_now')}
            </span>
          ) : (
            <span className={isStale(r, now) ? styles.stale : styles.muted}>{ago(r.lastUsed)}</span>
          ),
      },
      { id: 'id', header: t('web_admin_devices_col_id'), width: 220, hidden: true, sortValue: (r) => r.id, cell: (r) => <span className={styles.mono}>{r.id}</span> },
      {
        id: 'actions',
        header: '',
        width: 210,
        fixed: true,
        align: 'end',
        cell: (r) =>
          r.own ? (
            <span className={tableCss.rowActions}>
              <span className={styles.muted}>{t('web_admin_devices_this_device')}</span>
              <RowMenu items={menuItems(r)} label={t('web_admin_devices_row_menu_for', { p1: r.name })} />
            </span>
          ) : (
            <span className={tableCss.rowActions}>
              <button type="button" className={tableCss.rowAction} onClick={() => setRenaming(r)} data-focusable data-admin-device-action="rename">
                {t('web_admin_devices_rename')}
              </button>
              <button type="button" className={`${tableCss.rowAction} ${tableCss.danger}`} onClick={() => setRemoving(r)} data-focusable data-admin-device-action="remove">
                {t('web_admin_devices_remove')}
              </button>
              <RowMenu items={menuItems(r)} label={t('web_admin_devices_row_menu_for', { p1: r.name })} />
            </span>
          ),
      },
    ]
  }, [t, now, lang, menuItems])
  const table = useDataTable('devices', t('web_admin_devices_all'), columns, { id: 'used', desc: true })
  const sortedList = useSortedRows(table, list)
  if (devices.isError && isForbiddenError(devices.error)) {
    return (
      <DashPage name="devices">
        <DevicesBar />
        <AdminForbidden />
      </DashPage>
    )
  }

  const has = !!devices.data
  const num = (n: number) => (has ? shortNumber(n, lang) : '–')
  const active = rows.filter((r) => r.active).length
  const recent = rows.filter((r) => isRecent(r, now)).length
  // the tiles filter the list, as on Users; the same tile again shows everything
  const tile = (s: DeviceShow) => ({
    onClick: () => {
      setParam(setParams, 'show', s === 'all' || s === show ? null : s)
      shown.reset()
    },
    pressed: show === s,
  })
  const stale = rows.filter((r) => isStale(r, now)).length
  const others = rows.filter((r) => !r.own)

  return (
    <DashPage name="devices">
      <DevicesBar
        end={
          <WebButton kind="text" onClick={() => setCleaning(true)} data-admin-action="clean-devices">
            <LineIcon name="trash" />
            {t('web_admin_devices_clean_title')}
          </WebButton>
        }
      />
      <StatTiles label={t('web_admin_devices_tiles')}>
        <StatTile name="devices" icon={<TileIcon name="devices" />} value={num(rows.length)} caption={t('web_admin_devices_tile_devices')} {...tile('all')} />
        <StatTile name="active" icon={<TileIcon name="playCircle" />} value={num(active)} caption={t('web_admin_devices_tile_active')} {...tile('active')} />
        <StatTile name="recent" icon={<TileIcon name="time" />} value={num(recent)} caption={t('web_admin_devices_tile_recent')} {...tile('recent')} />
        <StatTile name="stale" icon={<TileIcon name="block" />} value={num(stale)} caption={t('web_admin_devices_tile_stale', { count: STALE_DAYS })} {...tile('stale')} />
      </StatTiles>
      <Panel
        name="devices"
        title={t('web_admin_devices_all')}
        end={
          <div className={tableCss.filters} role="group" aria-label={t('web_admin_devices_filters')}>
            <SearchField
              value={query}
              onChange={(v) => {
                setQuery(v)
                shown.reset()
              }}
              label={t('web_admin_devices_search')}
              width={220}
            />
            <Select
              value={userId ?? ''}
              onChange={(v) => setParam(setParams, 'user', v || null)}
              options={[{ value: '', label: t('web_admin_devices_people_plain') }, ...(users.data ?? []).map((u) => ({ value: u.id, label: u.name }))]}
              label={t('web_admin_devices_person')}
              width={200}
              name="person"
            />
            <Select value={app ?? ''} onChange={(v) => setParam(setParams, 'app', v || null)} options={[{ value: '', label: t('web_admin_devices_apps_all') }, ...apps.map((a) => ({ value: a, label: a }))]} label={t('web_admin_devices_app')} width={200} name="app" />
            <ColumnsMenu table={table} />
          </div>
        }
      >
        {blockState(devices) ?? (list.length === 0 ? (
          <BlockEmpty text={t('web_admin_devices_none_match_devices')} icon="search" />
        ) : (
          <div className={tableCss.tableBlock}>
            <DataTable table={table} rows={sortedList.slice(0, shown.count)} rowKey={(r) => `${r.id}|${r.userId ?? ''}`} rowProps={(r) => ({ 'data-admin-device': r.id, onContextMenu: (e) => context.open(e, menuItems(r)), onKeyDown: (e) => rowMenuKeys(e, menuItems(r)) })} rowMenu={(r) => ({ items: menuItems(r), label: t('web_admin_devices_row_menu_for', { p1: r.name }) })} />
            {context.menu}
            <div className={tableCss.footer}>
              <span>{t('web_admin_devices_shown', { p1: Math.min(shown.count, list.length), p2: list.length })}</span>
              {shown.moreButton(list.length, (count) => t('web_admin_devices_more', { count }), { 'data-admin-more': 'devices' })}
            </div>
          </div>
        ))}
      </Panel>
      <DangerStrip
        name="sign-out-others"
        title={t('web_admin_devices_sign_out_title')}
        body={t('web_admin_devices_sign_out_body')}
        action={t('web_admin_devices_sign_out_action')}
        onAction={() => setSignOutAll(true)}
        disabled={others.length === 0}
        disabledReason={t('web_admin_devices_sign_out_none')}
      />
      <RenameDeviceDialog device={renaming} onClose={() => setRenaming(null)} />
      <CleanDevicesDialog open={cleaning} rows={rows} now={now} onClose={() => setCleaning(false)} />
      <Confirm
        open={removing != null}
        tone="danger"
        title={t('web_admin_devices_remove_title', { p1: removing?.name ?? '' })}
        body={removing ? removeDeviceBody(removing.name, peopleOnDevice(rows, removing.id), i18n.language) : ''}
        confirmLabel={t('web_admin_devices_remove_device')}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const r = removing
          setRemoving(null)
          if (r) remove.mutate([r.id], { onSuccess: (result) => reportRemoval(result, t('web_admin_devices_removed', { p1: r.name })) })
        }}
      />
      <Confirm
        open={signOutAll}
        tone="danger"
        title={t('web_admin_devices_sign_out_confirm_title', { count: others.length })}
        body={t('web_admin_devices_sign_out_confirm_body', { count: others.length, p1: new Set(others.map((o) => o.userId ?? o.userName ?? o.id)).size })}
        confirmLabel={t('web_admin_devices_sign_out_confirm', { count: others.length })}
        onCancel={() => setSignOutAll(false)}
        onConfirm={() => {
          setSignOutAll(false)
          remove.mutate(
            others.map((r) => r.id),
            { onSuccess: (result) => reportRemoval(result, t('web_admin_devices_removed_many', { count: result.removed })) },
          )
        }}
      />
    </DashPage>
  )
}
