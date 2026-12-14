// The gallery's drop-downs and pop-up menus: the web kit's Select, RowMenu, Menu, ContextMenu (the Menu on a computer) and Popover, the admin PeoplePicker and DateRangePicker; each pop-up opens from its button.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DateRangePicker } from '../../../features/admin/ui/DateRangePicker'
import { PeoplePicker } from '../../../features/admin/ui/PeoplePicker'
import { ALL_PEOPLE } from '../../../features/admin/ui/peopleChoice'
import { RowMenu, type RowMenuItem } from '../../../ui/web/RowMenu'
import { Select } from '../../../ui/web/Select'
import { MaterialIcon } from '../../../ui/icons/MaterialIcon'
import { menuFrom } from '../../../ui/lib/contextMenu'
import { ContextMenu } from '../../../ui/overlays/ContextMenu'
import { Menu, type MenuItem } from '../../../ui/web/Menu'
import { CheckBox } from '../../../ui/web/CheckBox'
import { Popover } from '../../../ui/web/Popover'
import { GallerySection } from './GallerySection'
import { Opener } from './Opener'
import { Specimen } from './Specimen'

const noop = () => {}
const DAY = 86_400_000
// a fixed day, so the pictures do not change from one day to the next
const NOW = Date.UTC(2026, 11, 14, 12)
const PEOPLE = [
  { id: 'a'.repeat(32), name: 'Alpha' },
  { id: 'b'.repeat(32), name: 'Bravo' },
  { id: 'c'.repeat(32), name: 'Charlie' },
]

export function MenusSection() {
  const { t } = useTranslation()
  const [value, setValue] = useState('a')
  const options = [
    { value: 'a', label: t('enabled') },
    { value: 'b', label: t('disabled'), hint: t('name') },
    { value: 'c', label: t('none'), disabled: true },
  ]
  const rowItems: RowMenuItem[] = [
    { id: 'edit', label: t('settings'), icon: 'edit', shortcut: 'E', run: noop },
    { id: 'off', label: t('disabled'), disabled: true, reason: t('unknown'), run: noop },
    { id: 'delete', label: t('delete'), icon: 'trash', danger: true, run: noop },
  ]
  const menuItems: MenuItem[] = [
    { id: 'play', label: t('play'), icon: 'play', shortcut: 'P', run: noop },
    { id: 'settings', label: t('settings'), checked: true, run: noop },
    { id: 'off', label: t('disabled'), disabled: true, end: t('unknown'), run: noop },
    { id: 'more', label: t('more'), submenu: true, keepOpen: true, run: noop },
    { id: 'delete', label: t('delete'), icon: 'trash', danger: true, lineBefore: true, run: noop },
  ]
  const entries = [
    { headline: t('play'), leading: <MaterialIcon name="play_arrow" />, onSelect: noop },
    { headline: t('settings'), leading: <MaterialIcon name="settings" />, selected: true, onSelect: noop },
    { headline: t('delete'), leading: <MaterialIcon name="delete" />, leadingColor: 'var(--c-error)', onSelect: noop },
  ]
  return (
    <GallerySection id="menus" title="Drop-downs and pop-up menus">
      <Specimen
        kit="web"
        name="Select"
        file="src/ui/web/Select.tsx"
        note="its list opens on a click"
        states="interactive"
        render={(l) => <Select value={value} onChange={setValue} options={options} label={t('subtitles')} width={220} disabled={l.disabled} />}
      />
      <Specimen
        kit="admin"
        name="PeoplePicker"
        file="src/features/admin/ui/PeoplePicker.tsx"
        states={['default', 'hover', 'focus']}
        render={() => <PeoplePicker value={ALL_PEOPLE} onChange={noop} people={PEOPLE} label={t('name')} width={220} />}
      />
      <Specimen
        kit="web"
        name="RowMenu"
        file="src/ui/web/RowMenu.tsx"
        note="the ⋮ button; its menu opens on a click"
        states={['default', 'hover', 'focus', 'pressed']}
        render={() => <RowMenu items={rowItems} label={t('more')} />}
      />
      <Specimen
        kit="admin"
        name="DateRangePicker"
        file="src/features/admin/ui/DateRangePicker.tsx"
        render={() => (
          <Opener name="DateRangePicker">
            {(o) => o.anchor && <DateRangePicker anchor={o.anchor} from={NOW - 6 * DAY} to={NOW} earliest={NOW - 90 * DAY} keepsDays={90} now={NOW} onApply={o.close} onCancel={o.close} />}
          </Opener>
        )}
      />
      <Specimen
        kit="web"
        name="Menu"
        file="src/ui/web/Menu.tsx"
        note="dropped from its button; Sort, Filter, ⋮, More, the calendar's view, Request in 4K"
        render={() => <Opener name="Menu">{(o) => o.anchor && <Menu at={o.anchor} items={menuItems} label={t('more')} onClose={o.close} />}</Opener>}
      />
      <Specimen
        kit="web"
        name="ContextMenu"
        file="src/ui/overlays/ContextMenu.tsx"
        note="an item's right-click menu: the Menu on a computer, DialogPopup after a touch"
        render={() => (
          <Opener name="ContextMenu">{(o) => <ContextMenu open={o.open} title={t('more')} items={entries} point={o.anchor && menuFrom(o.anchor)} onClose={o.close} />}</Opener>
        )}
      />
      <Specimen
        kit="web"
        name="Popover"
        file="src/ui/web/Popover.tsx"
        note="an anchored panel: the calendar's filters and day list"
        render={() => (
          <Opener name="Popover">
            {(o) => (
              <Popover open={o.open} anchor={o.anchor} onClose={o.close} label={t('filter')}>
                <CheckBox checked onChange={noop}>
                  {t('subtitles')}
                </CheckBox>
                <CheckBox checked={false} onChange={noop}>
                  {t('library')}
                </CheckBox>
              </Popover>
            )}
          </Opener>
        )}
      />
    </GallerySection>
  )
}
