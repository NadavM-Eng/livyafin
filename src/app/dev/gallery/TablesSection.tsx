// The gallery's tables, panels and figures, which only the admin kit has: DataTable with its Columns and row menus, Pager, PageTabs, Panel, StatTile, BarList, SignInsChart and FolderBrowser.
import { useTranslation } from 'react-i18next'
import { BarList } from '../../../features/admin/ui/BarList'
import { ColumnsMenu } from '../../../features/admin/ui/ColumnsMenu'
import { DataTable, useDataTable, type TableColumn } from '../../../features/admin/ui/DataTable'
import { FolderBrowser } from '../../../features/admin/ui/FolderBrowser'
import { PageTabs } from '../../../features/admin/ui/PageTabs'
import { Pager } from '../../../features/admin/ui/Pager'
import { Panel, PanelNote, PanelSkeleton } from '../../../features/admin/ui/Panel'
import { SignInsChart } from '../../../features/admin/ui/SignInsChart'
import { StatTile, StatTiles, TileIcon } from '../../../features/admin/ui/StatTile'
import { GallerySection } from './GallerySection'
import { Specimen } from './Specimen'

type Row = { id: string; name: string; plays: number }

const ROWS: Row[] = [
  { id: '1', name: 'Alpha', plays: 42 },
  { id: '2', name: 'Bravo', plays: 7 },
  { id: '3', name: 'Charlie', plays: 19 },
]
const DAY = 86_400_000
const START = Date.UTC(2026, 11, 1)
const DAYS = Array.from({ length: 14 }, (_, i) => ({ day: START + i * DAY, ok: 3 + ((i * 5) % 7), failed: i % 4 === 0 ? 2 : 0 }))
const FOLDERS = [
  { Name: 'films', Path: '/media/films', Type: 'Directory' },
  { Name: 'series', Path: '/media/series', Type: 'Directory' },
]
const noop = () => {}

export function TablesSection() {
  const { t } = useTranslation()
  const columns: TableColumn<Row>[] = [
    { id: 'name', header: t('name'), width: 200, cell: (r) => r.name, sortValue: (r) => r.name },
    { id: 'plays', header: t('play'), width: 120, align: 'end', cell: (r) => r.plays, sortValue: (r) => r.plays, firstDesc: true },
  ]
  const table = useDataTable('dev-gallery', t('library'), columns, { id: 'name', desc: false })
  return (
    <GallerySection id="tables" title="Tables, panels and figures">
      <Specimen
        wide
        kit="admin"
        name="DataTable + ColumnsMenu + RowMenu"
        file="src/features/admin/ui/DataTable.tsx"
        render={() => (
          <>
            <ColumnsMenu table={table} />
            <DataTable
              table={table}
              rows={ROWS}
              rowKey={(r) => r.id}
              rowMenu={(r) => ({ label: r.name, items: [{ id: 'delete', label: t('delete'), icon: 'trash', danger: true, run: noop }] })}
            />
          </>
        )}
      />
      <Specimen wide kit="admin" name="Pager" file="src/features/admin/ui/Pager.tsx" render={() => <Pager page={0} perPage={30} total={214} noun="events" onChange={noop} />} />
      <Specimen
        kit="admin"
        name="PageTabs"
        file="src/features/admin/ui/PageTabs.tsx"
        render={() => (
          <PageTabs
            label={t('settings')}
            tabs={[
              { to: '/dev/gallery', label: t('settings'), end: true, marker: 'a' },
              { to: '/dev/gallery/none', label: t('library'), marker: 'b' },
            ]}
          />
        )}
      />
      <Specimen
        wide
        kit="admin"
        name="Panel + PanelNote + PanelSkeleton"
        file="src/features/admin/ui/Panel.tsx"
        render={() => (
          <Panel title={t('library')} sub={t('name')} name="gallery">
            <PanelNote>{t('delete_item')}</PanelNote>
            <PanelSkeleton rows={2} />
          </Panel>
        )}
      />
      <Specimen
        wide
        kit="admin"
        name="StatTile"
        file="src/features/admin/ui/StatTile.tsx"
        note="a figure, a pressed filter, a problem"
        render={() => (
          <StatTiles label={t('library')}>
            <StatTile icon={<TileIcon name="film" />} value="1,204" caption={t('library')} name="a" />
            <StatTile icon={<TileIcon name="people" />} value="12" caption={t('name')} onClick={noop} pressed name="b" />
            <StatTile icon={<TileIcon name="warn" />} value="3" caption={t('disabled')} problem name="c" />
          </StatTiles>
        )}
      />
      <Specimen
        wide
        kit="admin"
        name="BarList"
        file="src/features/admin/ui/BarList.tsx"
        render={() => <BarList label={t('library')} items={ROWS.map((r) => ({ key: r.id, label: r.name, value: r.plays }))} />}
      />
      <Specimen wide kit="admin" name="SignInsChart" file="src/features/admin/ui/SignInsChart.tsx" render={() => <SignInsChart days={DAYS} ok={70} failed={8} />} />
      <Specimen
        wide
        kit="admin"
        name="FolderBrowser"
        file="src/features/admin/ui/FolderBrowser.tsx"
        render={() => (
          <FolderBrowser fetchDirectory={async () => FOLDERS} fetchDrives={async () => FOLDERS} initialPath="/media" actionLabel={t('confirm')} onPick={noop} onCancel={noop} />
        )}
      />
    </GallerySection>
  )
}
