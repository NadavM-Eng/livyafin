// One device (board P-Device): its plays and time watched in 30 days, who used it, its name (renamed here), app and last use, its recent plays, and removing it.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { nav } from '../../../app/nav'
import { notice } from '../ui/notices'
import { getDeviceId } from '../../../api/session'
import { Confirm } from '../../../ui/web/Confirm'
import { useDevicePlays, useDeviceList, useItemDetails } from '../api/activity'
import { useSessions } from '../api/queries'
import { useStatsUsers } from '../api/statsQueries'
import { WebButton } from '../../../ui/web/WebButton'
import { BarList } from '../ui/BarList'
import { DangerStrip } from '../ui/DangerStrip'
import { FormRow, RowValue } from '../../../ui/web/FormRow'
import { DashPage, PageBar } from '../ui/PageBar'
import { Panel, PanelGrid, PanelNote } from '../ui/Panel'
import { StatTile, StatTiles, TileIcon } from '../ui/StatTile'
import { ColumnsMenu } from '../ui/ColumnsMenu'
import { DataTable, useDataTable, useSortedRows } from '../ui/DataTable'
import { ALL_PEOPLE } from '../ui/peopleChoice'
import { TextInput } from '../../../ui/web/TextInput'
import { deviceKey, filterEvents } from './activityModel'
import { removeDeviceBody, reportRemoval, useRemoveDevices, useRenameDevice } from './deviceMutations'
import tableCss from '../ui/tableTools.module.css'
import styles from './Devices.module.css'
import { adminWhen } from '../ui/adminWhen'
import { peopleOnDevice, toDeviceRows } from './devicesModel'
import { DEVICE_TABLE, useActivityColumns, type RowContext } from './activityColumns'
import { activitySearch } from './useActivityParams'
import { useNow } from '../../../lib/useNow'
import { BlockEmpty, BlockError, BlockLoading } from '../ui/BlockStates'
import { shortNumber } from '../ui/shortNumber'

/** Plays listed under "Recent activity". */
const RECENT_ROWS = 8

export default function DevicePage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { deviceId = '' } = useParams()
  const navigate = useNavigate()
  const devices = useDeviceList()
  const sessions = useSessions()
  const users = useStatsUsers()
  const now = useNow(30_000)
  const rename = useRenameDevice()
  const remove = useRemoveDevices()
  const [name, setName] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const own = getDeviceId()

  const raw = devices.data?.find((d) => d.Id === deviceId)
  const load = useDevicePlays(raw, 30)
  const row = raw ? toDeviceRows([raw], sessions.data, own)[0] : undefined
  // every sign-in of this device id: removing it signs them all out
  const people = peopleOnDevice(toDeviceRows((devices.data ?? []).filter((d) => d.Id === deviceId), undefined, own), deviceId)
  const key = raw ? deviceKey(raw.Name, raw.AppName) : null
  const events = load.data?.events
  const plays = key && events ? filterEvents(events, { people: ALL_PEOPLE, device: key, kind: 'play' }) : []
  const names = useMemo(() => new Map((users.data ?? []).map((u) => [u.id, u.name])), [users.data])
  const recent = plays.slice(0, RECENT_ROWS)
  const details = useItemDetails(recent.map((e) => e.itemId).filter((x): x is string => !!x))
  const plugin = load.data?.source === 'plugin'
  const ctx = useMemo<RowContext>(() => ({ details: details.data, names, deviceIds: new Map(), playing: new Map(), lang, days: 30, now }), [details.data, names, lang, now])
  const columns = useActivityColumns(ctx, DEVICE_TABLE)
  const table = useDataTable('device-activity', t('web_admin_devices_recent'), columns, { id: 'date', desc: true })
  const recentSorted = useSortedRows(table, recent)

  if (devices.isError && !devices.data) return <BlockError onRetry={() => void devices.refetch()} />
  if (!devices.data) return <BlockLoading />
  if (!raw || !row) {
    return (
      <DashPage name="device">
        <PageBar title={t('web_admin_devices_not_found_title')} parent={{ label: t('web_admin_devices_tab_devices'), to: nav.admin.devices() }} />
        <PanelNote>{t('web_admin_devices_not_found')}</PanelNote>
      </DashPage>
    )
  }

  const byUser = new Map<string, number>()
  for (const e of plays) if (e.userId) byUser.set(e.userId, (byUser.get(e.userId) ?? 0) + 1)
  const who = [...byUser.entries()].sort((a, b) => b[1] - a[1]).map(([id, value]) => ({ key: id, label: names.get(id) ?? '…', value }))
  const seconds = plays.reduce((s, e) => s + (e.seconds ?? 0), 0)
  const num = (n: number) => shortNumber(n, lang)
  const draft = name ?? row.name
  const sub = [raw.AppVersion ? `${raw.AppName} ${raw.AppVersion}` : raw.AppName, row.userName].filter(Boolean).join(' · ')

  return (
    <DashPage name="device">
      <PageBar title={<bdi dir="auto">{row.name}</bdi>} parent={{ label: t('web_admin_devices_tab_devices'), to: nav.admin.devices() }} sub={sub} />
      <StatTiles label={t('web_admin_devices_tiles')}>
        <StatTile name="plays" icon={<TileIcon name="playCircle" />} value={load.data && plugin ? num(plays.length) : '–'} caption={t('web_admin_devices_tile_plays', { p1: t('web_admin_devices_in_period', { count: 30 }) })} />
        <StatTile name="watched" icon={<TileIcon name="time" />} value={load.data && plugin ? t('web_admin_devices_hours', { p1: num(Math.round(seconds / 3600)) }) : '–'} caption={t('web_admin_devices_tile_watched', { p1: t('web_admin_devices_in_period', { count: 30 }) })} />
        <StatTile name="last-used" icon={<TileIcon name="signin" />} value={row.active ? t('web_admin_devices_now') : adminWhen(row.lastUsed, now, lang)} caption={t('web_admin_devices_tile_last_used')} />
        <StatTile name="people" icon={<TileIcon name="people" />} value={plugin ? num(who.length) : '–'} caption={t('web_admin_devices_tile_people')} />
      </StatTiles>
      <PanelGrid>
        <Panel name="device" span={8} title={t('web_admin_devices_this_device_panel')}>
          <div>
            <FormRow label={t('web_admin_devices_name')} field="device-name">
              <TextInput value={draft} onChange={setName} label={t('web_admin_devices_name')} width={240} maxLength={64} name="device-name" />
              <WebButton
                kind="text"
                disabled={draft.trim() === row.name || rename.isPending}
                onClick={() => rename.mutate({ id: row.id, name: draft }, { onSuccess: () => (setName(null), notice(t('web_admin_devices_renamed'))) })}
                data-admin-rename-save
              >
                {t('web_admin_devices_rename')}
              </WebButton>
            </FormRow>
            <FormRow label={t('web_admin_devices_col_app')} field="app">
              <RowValue>{raw.AppVersion ? `${raw.AppName} ${raw.AppVersion}` : raw.AppName}</RowValue>
            </FormRow>
            <FormRow label={t('web_admin_devices_last_person')} field="last-person">
              <RowValue>{row.userName ?? '–'}</RowValue>
            </FormRow>
            <FormRow label={t('web_admin_devices_col_last_used')} field="last-used">
              <RowValue>{row.active ? <span className={styles.active}>{t('web_admin_devices_active_now')}</span> : adminWhen(row.lastUsed, now, lang)}</RowValue>
            </FormRow>
          </div>
        </Panel>
        <Panel name="who" span={4} title={t('web_admin_devices_who_used')} end={<span className={styles.muted}>{t('web_admin_devices_tile_plays', { p1: t('web_admin_devices_in_period', { count: 30 }) })}</span>}>
          {!load.data ? <BlockLoading /> : !plugin ? <PanelNote>{t('web_admin_devices_needs_plugin')}</PanelNote> : who.length === 0 ? <BlockEmpty text={t('web_admin_devices_no_plays')} /> : <BarList items={who} label={t('web_admin_devices_who_used')} />}
        </Panel>
      </PanelGrid>
      <Panel
        name="recent"
        title={t('web_admin_devices_recent')}
        end={
          <span className={tableCss.filters}>
            <span className={styles.muted}>{t('web_admin_devices_period_days', { count: 30 })}</span>
            {plugin && recent.length > 0 && <ColumnsMenu table={table} />}
          </span>
        }
      >
        {!load.data ? (
          <BlockLoading />
        ) : !plugin ? (
          <PanelNote>{t('web_admin_devices_needs_plugin')}</PanelNote>
        ) : recent.length === 0 ? (
          <BlockEmpty text={t('web_admin_devices_no_plays')} />
        ) : (
          <div className={tableCss.tableBlock}>
            <DataTable table={table} rows={recentSorted} rowKey={(e) => e.key} rowProps={(e) => ({ 'data-admin-log-row': e.kind })} />
            <WebButton kind="text" to={`${nav.admin.activity()}${activitySearch({ deviceId: row.id, days: 30 })}`} className={styles.allLink} data-admin-device-activity>
              {t('web_admin_devices_all_activity')}
            </WebButton>
          </div>
        )}
      </Panel>
      <DangerStrip
        name="remove-device"
        title={t('web_admin_devices_remove_strip_title')}
        body={removeDeviceBody(row.name, people, lang)}
        action={t('web_admin_devices_remove_device')}
        onAction={() => setRemoving(true)}
        disabled={row.own}
        disabledReason={t('web_admin_devices_remove_own')}
      />
      <Confirm
        open={removing}
        tone="danger"
        title={t('web_admin_devices_remove_title', { p1: row.name })}
        body={removeDeviceBody(row.name, people, lang)}
        confirmLabel={t('web_admin_devices_remove')}
        onCancel={() => setRemoving(false)}
        onConfirm={() => {
          setRemoving(false)
          remove.mutate([row.id], {
            onSuccess: (result) => {
              if (reportRemoval(result, t('web_admin_devices_removed', { p1: row.name }))) navigate(nav.admin.devices())
            },
          })
        }}
      />
    </DashPage>
  )
}
