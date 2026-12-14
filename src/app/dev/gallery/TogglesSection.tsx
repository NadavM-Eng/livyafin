// The gallery's on/off controls: switches, checkboxes, radio choices and chips from the TV kit, the web look and the admin kit, off, on and in every state.
import { useTranslation } from 'react-i18next'
import { CheckBox } from '../../../ui/web/CheckBox'
import { CheckList } from '../../../ui/web/CheckList'
import { Chip } from '../../../ui/web/Chip'
import { ChipGroup } from '../../../ui/web/ChipGroup'
import { RadioList } from '../../../ui/web/RadioList'
import { RemovableChip } from '../../../ui/web/RemovableChip'
import { PageLanguageSwitch } from '../../../ui/inputs/PageLanguageSwitch'
import { Switch } from '../../../ui/inputs/Switch'
import { SelectedDot } from '../../../ui/overlays/SelectedDot'
import { SwitchItem } from '../../../ui/overlays/SwitchItem'
import { GallerySection } from './GallerySection'
import { Specimen } from './Specimen'

const noop = () => {}

export function TogglesSection() {
  const { t } = useTranslation()
  const choices = [
    { value: 'a', label: t('enabled') },
    { value: 'b', label: t('disabled') },
    { value: 'c', label: t('none'), disabled: true },
  ]
  return (
    <GallerySection id="toggles" title="Switches, checkboxes, radios, chips">
      <Specimen kit="web" name="Switch · off" file="src/ui/inputs/Switch.tsx" note="every switch draws through it" states={['default', 'hover', 'focus', 'disabled']} render={(l) => <Switch checked={false} onChange={noop} label={t('subtitles')} disabled={l.disabled} />} />
      <Specimen kit="web" name="Switch · on" file="src/ui/inputs/Switch.tsx" states={['default', 'hover', 'focus', 'disabled']} render={(l) => <Switch checked onChange={noop} label={t('subtitles')} disabled={l.disabled} />} />
      <Specimen
        kit="TV"
        name="SwitchItem"
        file="src/ui/overlays/SwitchItem.tsx"
        states="toggle"
        render={(l) => <SwitchItem headline={t('subtitles')} checked={l.on} onChange={noop} disabled={l.disabled} />}
      />
      <Specimen
        kit="web"
        name="CheckBox"
        file="src/ui/web/CheckBox.tsx"
        note="draws CheckInput"
        states={['default', 'on', 'mixed', 'hover', 'focus', 'disabled']}
        render={(l) => (
          <CheckBox checked={l.on && !l.mixed} mixed={l.mixed} onChange={noop} disabled={l.disabled}>
            {t('subtitles')}
          </CheckBox>
        )}
      />
      <Specimen
        kit="web"
        name="CheckList"
        file="src/ui/web/CheckList.tsx"
        render={() => <CheckList items={choices} value={['a']} onChange={noop} label={t('subtitles')} />}
      />
      <Specimen kit="TV" name="SelectedDot" file="src/ui/overlays/SelectedDot.tsx" states={['default', 'on']} render={(l) => <SelectedDot selected={l.on} />} />
      <Specimen
        kit="web"
        name="RadioList"
        file="src/ui/web/RadioList.tsx"
        states={['default', 'hover', 'focus']}
        render={() => <RadioList items={choices} value="a" onChange={noop} label={t('subtitles')} />}
      />
      <Specimen
        kit="web"
        name="Chip"
        file="src/ui/web/Chip.tsx"
        states={['default', 'on', 'hover', 'focus', 'pressed']}
        render={(l) => (
          <Chip on={l.on} onClick={noop}>
            {t('subtitles')}
          </Chip>
        )}
      />
      <Specimen
        kit="web"
        name="ChipGroup"
        file="src/ui/web/ChipGroup.tsx"
        render={() => <ChipGroup label={t('filter')} options={choices.slice(0, 2)} value="a" onChange={noop} />}
      />
      <Specimen
        kit="web"
        name="RemovableChip"
        file="src/ui/web/RemovableChip.tsx"
        states={['default', 'hover', 'focus', 'pressed']}
        render={() => <RemovableChip label={t('subtitles')} removeLabel={t('remove')} onRemove={noop} />}
      />
      <Specimen
        kit="TV"
        name="PageLanguageSwitch"
        file="src/ui/inputs/PageLanguageSwitch.tsx"
        note="sign-in pages; it really switches the language"
        states={['default', 'hover', 'focus']}
        render={() => <PageLanguageSwitch />}
      />
    </GallerySection>
  )
}
