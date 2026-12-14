// The admin Libraries page (design D, boards P-Libraries and P-Libraries-busy): scan progress, Scan all and Add library in the top bar, four tiles, the list of libraries with their folders and counts, the defaults link, items by library and the last library scan.
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { nav } from '../../../app/nav'
import { Confirm } from '../../../ui/web/Confirm'
import { useItemCounts, useLibraryCounts, useVirtualFolders } from '../api/libraries'
import { useScheduledTasks } from '../api/queries'
import { useRefreshLibraries, useStopTask } from '../api/serverActions'
import { isForbiddenError } from '../shell/gate'
import { WebButton } from '../../../ui/web/WebButton'
import { AdminForbidden } from '../ui/AdminForbidden'
import { BarList } from '../ui/BarList'
import { FormRow } from '../../../ui/web/FormRow'
import { LineIcon } from '../../../ui/web/LineIcon'
import { DashPage, PageBar } from '../ui/PageBar'
import { Panel, PanelGrid } from '../ui/Panel'
import { ProgressBar2 } from '../ui/ProgressBar2'
import { StatTile, StatTiles, TileIcon } from '../ui/StatTile'
import { AddLibraryDialog } from './AddLibraryDialog'
import styles from './Libraries.module.css'
import { runMinutes, scanTask, scheduleLines, typeKey } from './librariesModel'
import { TypeIcon } from './TypeIcon'
import { useNow } from '../../../lib/useNow'
import { normaliseId } from '../api/ids'
import { BlockEmpty, BlockError, BlockLoading } from '../ui/BlockStates'
import { adminWhen } from '../ui/adminWhen'
import { shortNumber } from '../ui/shortNumber'

/** Bars before "+N more libraries". */
const BAR_ROWS = 6

export default function LibrariesPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const folders = useVirtualFolders()
  const counts = useItemCounts()
  const perLibrary = useLibraryCounts(folders.data)
  const tasks = useScheduledTasks()
  const scanAll = useRefreshLibraries()
  const stopTask = useStopTask()
  const now = useNow(30_000)
  const [dialog, setDialog] = useState<null | 'scan' | 'stop' | 'add'>(null)
  const [allBars, setAllBars] = useState(false)
  const lang = i18n.language
  const num = (n: number | null | undefined) => (n == null ? '–' : shortNumber(n, lang))
  const full = (n: number) => new Intl.NumberFormat(lang).format(n)

  // a tile for a kind only when a library can hold it (its own type, or a mixed library that has some);
  // without music, home videos and photos take the last tile when there are any
  const types = new Set<string>((folders.data ?? []).map((f) => f.CollectionType ?? 'mixed'))
  const has = (type: string, count: number | undefined) => types.has(type) || (types.has('mixed') && (count ?? 0) > 0)
  const homeLibraries = (folders.data ?? []).filter((f) => f.CollectionType === 'homevideos')
  const homeCount = homeLibraries.reduce((a, f) => a + (perLibrary.data?.get(normaliseId(f.ItemId) ?? '')?.main ?? 0), 0)
  const loaded = !!folders.data && !!counts.data
  const showMovies = !loaded || has('movies', counts.data?.MovieCount)
  const showShows = !loaded || has('tvshows', counts.data?.EpisodeCount)
  const showSongs = !loaded || has('music', counts.data?.SongCount)
  const showHome = loaded && !showSongs && homeLibraries.length > 0

  const task = scanTask(tasks.data)
  const running = task?.State === 'Running'
  const percent = task?.CurrentProgressPercentage ?? 0
  const folderCount = (folders.data ?? []).reduce((a, f) => a + (f.Locations?.length ?? 0), 0)
  const bars = useMemo(
    () =>
      (folders.data ?? [])
        .map((f) => {
          const c = perLibrary.data?.get(normaliseId(f.ItemId) ?? '')
          return { key: normaliseId(f.ItemId) ?? f.Name ?? '', label: f.Name ?? '', value: c ? (c.episodes ?? c.main) : 0 }
        })
        .filter((b) => b.value > 0)
        .sort((a, b) => b.value - a.value),
    [folders.data, perLibrary.data],
  )

  if (folders.isError && isForbiddenError(folders.error)) {
    return (
      <DashPage name="libraries">
        <PageBar title={t('web_admin_libraries_title')} />
        <AdminForbidden />
      </DashPage>
    )
  }

  const last = task?.LastExecutionResult
  const took = runMinutes(last?.StartTimeUtc, last?.EndTimeUtc)
  const taskLink = task?.Id ? nav.admin.task(task.Id) : nav.admin.tasks()

  return (
    <DashPage name="libraries">
      <PageBar
        title={t('web_admin_libraries_title')}
        end={
          <>
            <WebButton kind="text" onClick={() => setDialog('scan')} disabled={scanAll.isPending || running} data-admin-action="scan-all">
              <LineIcon name="refresh" />
              {t('web_admin_libraries_scan_all')}
            </WebButton>
            <WebButton kind="text" onClick={() => setDialog('add')} data-admin-action="add-library">
              <LineIcon name="plus" />
              {t('web_admin_libraries_add')}
            </WebButton>
          </>
        }
      >
        {running && (
          <span className={styles.scanning} data-admin-scanning>
            <ProgressBar2 value={percent} label={t('web_admin_libraries_scan_progress')} className={styles.scanBar} />
            <span className={styles.muted}>{t('web_admin_libraries_scanning', { p1: Math.round(percent) })}</span>
            <WebButton kind="text" onClick={() => setDialog('stop')} className={styles.stop}>
              {t('web_admin_libraries_stop')}
            </WebButton>
          </span>
        )}
      </PageBar>

      <StatTiles label={t('web_admin_libraries_tiles')}>
        <StatTile
          name="libraries"
         
          icon={<TileIcon name="library" />}
          value={num(folders.data?.length)}
          caption={`${t('web_admin_libraries_tile_libraries', { count: folders.data?.length ?? 0 })} · ${t('web_admin_libraries_tile_folders', { count: folderCount, p1: full(folderCount) })}`}
        />
        {showMovies && <StatTile name="movies" icon={<TileIcon name="film" />} value={num(counts.data?.MovieCount)} caption={t('web_admin_libraries_tile_movies')} />}
        {showShows && (
          <StatTile
            name="episodes"
           
            icon={<TileIcon name="screen" />}
            value={num(counts.data?.EpisodeCount)}
            caption={`${t('web_admin_libraries_tile_episodes')} · ${t('web_admin_libraries_tile_shows', { count: counts.data?.SeriesCount ?? 0, p1: full(counts.data?.SeriesCount ?? 0) })}`}
          />
        )}
        {showSongs && (
          <StatTile
            name="songs"
           
            icon={<TileIcon name="note" />}
            value={num(counts.data?.SongCount)}
            caption={`${t('web_admin_libraries_tile_songs')} · ${t('web_admin_libraries_tile_albums', { count: counts.data?.AlbumCount ?? 0, p1: full(counts.data?.AlbumCount ?? 0) })}`}
          />
        )}
        {showHome && <StatTile name="home" icon={<TileIcon name="film" />} value={perLibrary.data ? num(homeCount) : '–'} caption={t('web_admin_libraries_tile_home')} />}
      </StatTiles>

      <PanelGrid>
        <Panel name="libraries" span={8} title={t('web_admin_libraries_list')} end={folders.data ? <span className={styles.count}>{t('web_admin_libraries_count', { count: folders.data.length })}</span> : undefined}>
          {folders.isError && !folders.data ? (
            <BlockError onRetry={() => void folders.refetch()} />
          ) : !folders.data ? (
            <BlockLoading />
          ) : (
            <div className={styles.table} role="table" aria-label={t('web_admin_libraries_list')}>
              {folders.data.length > 0 && (
                <div className={styles.head} role="row">
                  <span role="columnheader" className={styles.nameHead}>
                    {t('web_admin_libraries_column_library')}
                  </span>
                  <span role="columnheader">{t('web_admin_libraries_column_folders')}</span>
                  <span role="columnheader">{t('web_admin_libraries_column_items')}</span>
                </div>
              )}
              {folders.data.length === 0 && <BlockEmpty text={t('web_admin_libraries_none')} />}
              {folders.data.map((f) => {
                const id = normaliseId(f.ItemId) ?? ''
                const c = perLibrary.data?.get(id)
                const locs = f.Locations ?? []
                const items = c
                  ? [t(`web_admin_libraries_kind_${c.mainKind}`, { count: c.main, p1: full(c.main) }), c.episodes != null ? t('web_admin_libraries_kind_episodes', { count: c.episodes, p1: full(c.episodes) }) : null].filter(Boolean).join(' · ')
                  : perLibrary.isPending
                    ? '…'
                    : '–'
                return (
                  <Link key={id} to={nav.admin.library(id)} className={styles.row} role="row" aria-label={t('web_admin_libraries_open', { p1: f.Name ?? '' })} data-admin-library={id} data-focusable data-admin-row>
                    <span role="cell" className={styles.nameCell}>
                      <span className={styles.icon}>
                        <TypeIcon type={f.CollectionType} />
                      </span>
                      <span className={styles.nameText}>
                        <span className={styles.name} dir="auto">
                          {f.Name}
                        </span>
                        <span className={styles.muted}> · {t(typeKey(f.CollectionType))}</span>
                      </span>
                    </span>
                    <span role="cell" className={styles.path} dir="ltr">
                      {locs.length === 0 ? t('web_admin_libraries_no_folders') : locs[0]}
                      {locs.length > 1 && <span className={styles.muted}> {t('web_admin_libraries_more_folders', { p1: locs.length - 1 })}</span>}
                    </span>
                    <span role="cell" className={`${styles.muted} ${styles.items}`}>
                      {items}
                    </span>
                    <span className={styles.chevron} aria-hidden="true">
                      ›
                    </span>
                  </Link>
                )
              })}
              <Link to={nav.admin.libraryDefaults()} className={`${styles.row} ${styles.defaults}`} data-admin-library-defaults data-focusable data-admin-row>
                <span className={styles.nameCell}>
                  <span className={styles.icon} />
                  <span className={styles.nameText}>
                    <span className={styles.defaultsName}>{t('web_admin_libraries_defaults')}</span>
                    <span className={styles.muted}> · {t('web_admin_libraries_defaults_sub')}</span>
                  </span>
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  ›
                </span>
              </Link>
            </div>
          )}
        </Panel>
        <div className={styles.side}>
          <Panel name="items-by-library" title={t('web_admin_libraries_items_by')}>
            {!perLibrary.data ? (
              perLibrary.isError ? <BlockError onRetry={() => void perLibrary.refetch()} /> : <BlockLoading />
            ) : bars.length === 0 ? (
              <BlockEmpty text={t('web_admin_libraries_none')} />
            ) : (
              <>
                <BarList items={allBars ? bars : bars.slice(0, BAR_ROWS)} label={t('web_admin_libraries_items_by')} />
                {bars.length > BAR_ROWS && (
                  <button type="button" className={styles.more} aria-expanded={allBars} onClick={() => setAllBars((a) => !a)} data-focusable>
                    {allBars ? t('web_admin_kit_show_fewer') : t('web_admin_libraries_more', { count: bars.length - BAR_ROWS })}
                  </button>
                )}
              </>
            )}
          </Panel>
          <Panel
            name="last-scan"
            title={t('web_admin_libraries_last_scan')}
            end={
              <WebButton kind="text" to={taskLink} className={styles.headAction}>
                {t('web_admin_libraries_task')}
              </WebButton>
            }
          >
            {!tasks.data ? (
              tasks.isError ? <BlockError onRetry={() => void tasks.refetch()} /> : <BlockLoading />
            ) : (
              <div>
                <FormRow label={t('web_admin_libraries_started')}>
                  <span>{running ? t('web_admin_libraries_running_now', { p1: Math.round(percent) }) : last?.StartTimeUtc ? adminWhen(Date.parse(last.StartTimeUtc), now, lang) : t('web_admin_libraries_never')}</span>
                </FormRow>
                <FormRow label={t('web_admin_libraries_last_run')}>
                  <span className={last?.Status === 'Failed' ? styles.failed : undefined}>
                    {last?.EndTimeUtc
                      ? last.Status === 'Failed'
                        ? t('web_admin_libraries_failed', { p1: adminWhen(Date.parse(last.EndTimeUtc ?? ''), now, lang) })
                        : t('web_admin_libraries_took', { p1: adminWhen(Date.parse(last.EndTimeUtc ?? ''), now, lang), p2: new Intl.NumberFormat(lang, { style: 'unit', unit: 'minute', unitDisplay: 'short' }).format(took ?? 0) })
                      : t('web_admin_libraries_never')}
                  </span>
                </FormRow>
                <FormRow label={t('web_admin_libraries_next')}>
                  <span>{scheduleLines(task?.Triggers).map((l) => t(l.key, { count: l.count, p1: l.p1 })).join(' · ') || t('web_admin_libraries_manual')}</span>
                </FormRow>
              </div>
            )}
          </Panel>
        </div>
      </PanelGrid>

      <Confirm
        open={dialog === 'scan'}
        title={t('web_admin_libraries_scan_title')}
        body={t('web_admin_libraries_scan_body')}
        confirmLabel={t('web_admin_libraries_scan')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null)
          scanAll.mutate()
        }}
      />
      <Confirm
        open={dialog === 'stop'}
        tone="danger"
        title={t('web_admin_libraries_stop_title')}
        body={t('web_admin_libraries_stop_body')}
        confirmLabel={t('web_admin_libraries_stop')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null)
          if (task?.Id) stopTask.mutate(task.Id)
        }}
      />
      <AddLibraryDialog
        open={dialog === 'add'}
        onClose={() => setDialog(null)}
        onAdded={(id) => {
          if (id) navigate(nav.admin.library(id))
        }}
      />
    </DashPage>
  )
}
