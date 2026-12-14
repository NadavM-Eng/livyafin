// Devices and activity › Activity (boards P-Activity, P-Activity-busy, P-Activity-person): four tiles, the log of the chosen period grouped by day with filters for person, device and kind, and, for one person, what they watched with how far each play got, their plays per day, devices and sign-ins.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useActivityEvents, useDeviceList, useItemDetails, deviceName } from '../api/activity'
import { adminKey } from '../api/keys'
import { useSessions } from '../api/queries'
import { useReadAgainOnActivity } from '../api/useReadAgainOnActivity'
import { useStatsUsers } from '../api/statsQueries'
import { isForbiddenError } from '../shell/gate'
import { AdminForbidden } from '../ui/AdminForbidden'
import { DashPage } from '../ui/PageBar'
import { Panel, PanelNote } from '../ui/Panel'
import { ColumnsMenu } from '../ui/ColumnsMenu'
import { DataTable, useDataTable, useSortedRows } from '../ui/DataTable'
import { PeoplePicker } from '../ui/PeoplePicker'
import { ALL_PEOPLE, isAllPeople, singlePerson } from '../ui/peopleChoice'
import { Select } from '../../../ui/web/Select'
import { StatTile, StatTiles, TileIcon } from '../ui/StatTile'
import { ACTIVITY_KINDS, countKinds, deviceKey, filterEvents, type ActivityEvent } from './activityModel'
import { LogDetails } from './LogDetails'
import tableCss from '../ui/tableTools.module.css'
import styles from './Devices.module.css'
import { DevicesBar } from './DevicesBar'
import { LOG_TABLE, PERSON_TABLE, useActivityColumns, type RowContext } from './activityColumns'
import { Pager } from '../ui/Pager'
import { PersonPanels } from './PersonPanels'
import { ACTIVITY_PERIODS, useActivityParams } from './useActivityParams'
import { useNow } from '../../../lib/useNow'
import { normaliseId } from '../api/ids'
import { BlockError, BlockLoading } from '../ui/BlockStates'
import { shortNumber } from '../ui/shortNumber'
import { appName } from '../api/playStats'

/** Played items looked up at most, so Item and How far can sort the whole list (one request per 80). */
const ITEM_LOOKUP_CAP = 1600

export default function ActivityPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const [p, set] = useActivityParams()
  const load = useActivityEvents(p.days)
  const users = useStatsUsers()
  const devices = useDeviceList()
  const sessions = useSessions()
  const now = useNow(30_000)
  // the log row whose details are open, and the row element they sit under
  const [openRow, setOpenRow] = useState<{ event: ActivityEvent; anchor: HTMLElement } | null>(null)
  const detailTitle = (e: ActivityEvent) =>
    e.kind === 'signin' ? t('web_admin_devices_signed_in') : e.kind === 'failed' ? t('web_admin_devices_failed_signin') : e.kind === 'play' ? t('web_admin_devices_watched') : (e.text ?? '')

  useReadAgainOnActivity(adminKey('log', 'events'), load.dataUpdatedAt)

  const names = useMemo(() => new Map((users.data ?? []).map((u) => [u.id, u.name])), [users.data])
  const device = p.deviceId ? devices.data?.find((d) => d.Id === p.deviceId) : undefined
  const deviceIds = useMemo(() => {
    const m = new Map<string, string>()
    // most recently used first: a name shared by two devices points at the newer one
    for (const d of devices.data ?? []) if (d.Id && !m.has(deviceKey(d.Name, d.AppName))) m.set(deviceKey(d.Name, d.AppName), d.Id)
    return m
  }, [devices.data])
  const playing = useMemo(() => {
    const m = new Map<string, NonNullable<typeof sessions.data>[number]>()
    for (const s of sessions.data ?? []) if (s.NowPlayingItem?.Id) m.set(`${normaliseId(s.UserId)}:${normaliseId(s.NowPlayingItem.Id)}`, s)
    return m
  }, [sessions.data])

  const events = useMemo(() => load.data?.events ?? [], [load.data])
  const plugin = load.data?.source === 'plugin'
  const devKey = device ? deviceKey(device.Name, device.AppName) : null
  const forPerson = useMemo(() => filterEvents(events, { people: p.people, device: devKey, kind: null }), [events, p.people, devKey])
  const counts = countKinds(forPerson)
  const list = useMemo(() => (p.kind ? forPerson.filter((e) => e.kind === p.kind) : forPerson), [forPerson, p.kind])
  // only the newest play of each person and item can still be playing
  const live = useMemo(() => {
    const m = new Map<string, NonNullable<typeof sessions.data>[number]>()
    const seen = new Set<string>()
    for (const e of list) {
      if (e.kind !== 'play') continue
      const k = `${e.userId}:${e.itemId}`
      if (seen.has(k)) continue
      seen.add(k)
      const s = playing.get(k)
      if (s) m.set(k, s)
    }
    return m
  }, [list, playing])
  // titles and lengths of every played item in the list (so Item and How far sort the whole list), up to a cap
  const allIds = useMemo(() => [...new Set(list.map((e) => e.itemId).filter((x): x is string => !!x))], [list])
  const capped = allIds.length > ITEM_LOOKUP_CAP
  const personName = p.userId ? names.get(p.userId) : undefined
  const personPlays = !!p.userId && p.kind === 'play'
  const title = personPlays ? t('web_admin_devices_what_watched', { p1: personName ?? '' }) : personName ? t('web_admin_devices_activity_of', { p1: personName }) : t('web_admin_devices_log')
  const details = useItemDetails(capped ? allIds.slice(0, ITEM_LOOKUP_CAP) : allIds)
  const ctx = useMemo<RowContext>(() => ({ details: details.data, names, deviceIds, playing: live, lang, days: p.days, now }), [details.data, names, deviceIds, live, lang, p.days, now])
  const columns = useActivityColumns(ctx, personPlays ? PERSON_TABLE : LOG_TABLE)
  const table = useDataTable(personPlays ? 'activity-person' : 'activity-log', title, columns, { id: 'date', desc: true })
  const sortedList = useSortedRows(table, list)
  const pages = Math.max(1, Math.ceil(list.length / p.perPage))
  const page = Math.min(p.page, pages - 1)
  const pageRows = sortedList.slice(page * p.perPage, (page + 1) * p.perPage)

  if (load.isError && isForbiddenError(load.error)) {
    return (
      <DashPage name="activity">
        <DevicesBar />
        <AdminForbidden />
      </DashPage>
    )
  }

  const dash = '–'
  const num = (n: number) => shortNumber(n, lang)
  const periodLabel = (d: number) => (d === 1 ? t('web_admin_devices_period_today') : t('web_admin_devices_period_days', { count: d }))
  const inPeriod = (d: number) => (d === 1 ? t('web_admin_devices_in_period_today') : t('web_admin_devices_in_period', { count: d }))
  const plays = forPerson.filter((e) => e.kind === 'play')
  const seconds = plays.reduce((s, e) => s + (e.seconds ?? 0), 0)
  const hours = t('web_admin_devices_hours', { p1: num(Math.round(seconds / 3600)) })
  const has = !!load.data
  const kindTile = (kind: ActivityEvent['kind']) => ({ onClick: () => set({ kind: p.kind === kind ? null : kind }), pressed: p.kind === kind })

  const personDevices = new Set(plays.map((e) => deviceKey(e.device, e.client)))
  const tiles = p.userId ? (
    <>
      <StatTile name="plays" icon={<TileIcon name="playCircle" />} value={has ? num(counts.play) : dash} caption={t('web_admin_devices_tile_person_plays', { p1: personName ?? '', p2: inPeriod(p.days) })} {...kindTile('play')} />
      {plugin ? (
        <StatTile name="watched" icon={<TileIcon name="time" />} value={has ? hours : dash} caption={t('web_admin_devices_tile_watched', { p1: inPeriod(p.days) })} />
      ) : (
        <StatTile name="signins" icon={<TileIcon name="signin" />} value={has ? num(counts.signin) : dash} caption={t('web_admin_devices_tile_signins')} {...kindTile('signin')} />
      )}
      <StatTile name="devices" icon={<TileIcon name="devices" />} value={has && plugin ? num(personDevices.size) : dash} caption={t('web_admin_devices_tile_devices_used')} anchor="person-devices" />
      <LastSeenTile userId={p.userId} now={now} />
    </>
  ) : (
    <>
      <StatTile name="plays" icon={<TileIcon name="playCircle" />} value={has ? num(counts.play) : dash} caption={t('web_admin_devices_tile_plays', { p1: inPeriod(p.days) })} {...kindTile('play')} />
      {plugin ? (
        <StatTile name="watched" icon={<TileIcon name="time" />} value={has ? hours : dash} caption={t('web_admin_devices_tile_watched', { p1: inPeriod(p.days) })} />
      ) : (
        <StatTile name="people" icon={<TileIcon name="people" />} value={has ? num(new Set(plays.map((e) => e.userId)).size) : dash} caption={t('web_admin_devices_tile_people_watched')} />
      )}
      <StatTile name="signins" icon={<TileIcon name="signin" />} value={has ? num(counts.signin) : dash} caption={t('web_admin_devices_tile_signins')} {...kindTile('signin')} />
      <StatTile name="failed" problem icon={<TileIcon name="error" />} value={has ? num(counts.failed) : dash} caption={t('web_admin_devices_tile_failed')} {...kindTile('failed')} />
    </>
  )

  const deviceOptions = [
    { value: '', label: t('web_admin_devices_devices_all') },
    ...(devices.data ?? []).filter((d) => d.Id).map((d) => ({ value: d.Id ?? '', label: [deviceName(d), appName(d.AppName)].filter(Boolean).join(' · ') })),
    ...(p.deviceId && !device ? [{ value: p.deviceId, label: '…' }] : []),
  ]
  const kindOptions = [
    { value: '', label: t('web_admin_devices_kind_all') },
    ...ACTIVITY_KINDS.map((k) => ({ value: k, label: t(`web_admin_devices_kind_${k}`), hint: has ? num(counts[k]) : undefined })),
  ]
  const filtered = !isAllPeople(p.people) || !!(p.deviceId || p.kind)

  return (
    <DashPage name="activity">
      <DevicesBar />
      <StatTiles label={t('web_admin_devices_tiles')}>{tiles}</StatTiles>
      <Panel
        name="log"
        title={title}
        end={
          <div className={tableCss.filters} role="group" aria-label={t('web_admin_devices_filters')}>
            <Select value={String(p.days)} onChange={(v) => set({ days: Number(v) })} options={ACTIVITY_PERIODS.map((d) => ({ value: String(d), label: periodLabel(d) }))} label={t('web_admin_devices_period')} width={200} name="period" />
            <PeoplePicker
              value={p.people}
              onChange={(next) => set({ people: next, kind: singlePerson(next) && !p.kind ? 'play' : p.kind })}
              people={users.data ?? []}
              label={t('web_admin_devices_person')}
              width={240}
              name="person"
            />
            {(plugin || p.deviceId) && <Select value={p.deviceId ?? ''} onChange={(v) => set({ deviceId: v || null })} options={deviceOptions} label={t('web_admin_devices_device')} width={240} name="device" />}
            <Select value={p.kind ?? ''} onChange={(v) => set({ kind: (v || null) as ActivityEvent['kind'] | null })} options={kindOptions} label={t('web_admin_devices_kind')} width={220} name="kind" />
            {filtered && (
              <button type="button" className={styles.clear} onClick={() => set({ people: ALL_PEOPLE, deviceId: null, kind: null })} data-focusable data-admin-clear-filters>
                {t('web_admin_devices_clear')}
              </button>
            )}
          </div>
        }
      >
        {load.isError && !load.data ? (
          <BlockError onRetry={() => void load.refetch()} />
        ) : !load.data ? (
          <BlockLoading />
        ) : (
          <>
            {list.length === 0 ? (
              <>
                {load.data.partial && <PanelNote>{t('web_admin_devices_note_partial')}</PanelNote>}
                {load.data.pluginFailed && <PanelNote>{t('web_admin_devices_note_plugin_failed')}</PanelNote>}
                {!plugin && !load.data.pluginFailed && (p.kind === 'play' || !p.kind) && <PanelNote>{t('web_admin_devices_note_core')}</PanelNote>}
                {p.deviceId && p.kind !== 'play' && <PanelNote>{t('web_admin_devices_note_device')}</PanelNote>}
                {!isAllPeople(p.people) && p.kind !== 'play' && p.kind !== 'signin' && <PanelNote>{t('web_admin_devices_note_people')}</PanelNote>}
                <PanelNote>{t(filtered ? 'web_admin_devices_none_match' : 'web_admin_devices_none')}</PanelNote>
              </>
            ) : (
              <div className={tableCss.tableBlock} data-admin-log={personPlays ? 'plays' : 'events'}>
                {/* the table's own line: what the list leaves out at its start, the Columns menu at its end */}
                <div className={styles.toolbar}>
                  <div className={styles.toolbarNotes}>
                    {load.data.partial && <PanelNote>{t('web_admin_devices_note_partial')}</PanelNote>}
                    {load.data.pluginFailed && <PanelNote>{t('web_admin_devices_note_plugin_failed')}</PanelNote>}
                    {!plugin && !load.data.pluginFailed && (p.kind === 'play' || !p.kind) && <PanelNote>{t('web_admin_devices_note_core')}</PanelNote>}
                    {p.deviceId && p.kind !== 'play' && <PanelNote>{t('web_admin_devices_note_device')}</PanelNote>}
                    {!isAllPeople(p.people) && p.kind !== 'play' && p.kind !== 'signin' && <PanelNote>{t('web_admin_devices_note_people')}</PanelNote>}
                    {capped && (table.sort.id === 'item' || table.sort.id === 'far') && <PanelNote>{t('web_admin_devices_note_sort_cap', { count: ITEM_LOOKUP_CAP })}</PanelNote>}
                  </div>
                  <ColumnsMenu table={table} />
                </div>
                <DataTable table={table} rows={pageRows} rowKey={(e) => e.key} rowProps={(e) => ({
                    'data-admin-log-row': e.kind,
                    'data-playing': (e.kind === 'play' && ctx.playing.has(`${e.userId}:${e.itemId}`)) || undefined,
                    // a click on the row (not on its link) or Enter opens its details (S-Devices-Playback)
                    tabIndex: 0,
                    'aria-haspopup': 'dialog',
                    onClick: (ev) => {
                      if ((ev.target as Element).closest('a, button')) return
                      setOpenRow(openRow?.event.key === e.key ? null : { event: e, anchor: ev.currentTarget })
                    },
                    onKeyDown: (ev) => {
                      if (ev.key === 'Enter' && ev.target === ev.currentTarget) {
                        ev.preventDefault()
                        setOpenRow({ event: e, anchor: ev.currentTarget })
                      }
                    },
                    'data-open': openRow?.event.key === e.key || undefined,
                  })}
                />
                {openRow && <LogDetails event={openRow.event} title={detailTitle(openRow.event)} anchor={openRow.anchor} onClose={() => setOpenRow(null)} />}
                <Pager page={page} perPage={p.perPage} total={list.length} noun={personPlays ? 'plays' : 'events'} onChange={(n) => set({ page: n.page, perPage: n.perPage })} />
              </div>
            )}
          </>
        )}
      </Panel>
      {p.userId && <PersonPanels userId={p.userId} name={personName ?? ''} events={forPerson} days={p.days} now={now} />}
    </DashPage>
  )
}

function LastSeenTile({ userId, now }: { userId: string; now: number }) {
  const { t, i18n } = useTranslation()
  const sessions = useSessions()
  const devices = useDeviceList()
  const active = (sessions.data ?? []).some((s) => normaliseId(s.UserId) === userId)
  const last = Math.max(0, ...(devices.data ?? []).filter((d) => normaliseId(d.LastUserId) === userId).map((d) => Date.parse(d.DateLastActivity ?? '') || 0))
  const value = active ? t('web_admin_devices_now') : last ? shortAgo(now - last, i18n.language) : '–'
  return <StatTile name="last-seen" icon={<TileIcon name="signin" />} value={value} caption={t('web_admin_devices_tile_last_seen')} />
}

/** "2 min", "3 h", "5 days": the size of a gap, for a tile. */
function shortAgo(ms: number, lang: string): string {
  const fmt = (n: number, unit: 'minute' | 'hour' | 'day') => new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'short' }).format(n)
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return fmt(min, 'minute')
  const h = Math.round(min / 60)
  if (h < 48) return fmt(h, 'hour')
  return fmt(Math.round(h / 24), 'day')
}
