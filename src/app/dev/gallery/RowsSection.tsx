// The gallery's setting rows and list rows: the TV kit's Settings rows (ClickPreference, SwitchPreference, ChoicePreference, SliderPreference) and ListItem beside the admin kit's SettingRow, FormRow, SwitchRow and ProviderList.
import { useTranslation } from 'react-i18next'
import { FormRow, RowValue, SwitchRow } from '../../../ui/web/FormRow'
import { ProviderList } from '../../../features/admin/ui/ProviderList'
import { SettingRow } from '../../../ui/web/SettingRow'
import { TextInput } from '../../../ui/web/TextInput'
import { MaterialIcon } from '../../../ui/icons/MaterialIcon'
import { ListItem } from '../../../ui/overlays/ListItem'
import { ChoicePreference } from '../../../ui/prefs/ChoicePreference'
import { ClickPreference } from '../../../ui/prefs/ClickPreference'
import { SliderPreference } from '../../../ui/prefs/SliderPreference'
import { SwitchPreference } from '../../../ui/prefs/SwitchPreference'
import { GallerySection } from './GallerySection'
import { Specimen } from './Specimen'
import { Switch } from '../../../ui/inputs/Switch'

const noop = () => {}

export function RowsSection() {
  const { t } = useTranslation()
  return (
    <GallerySection id="rows" title="Setting rows and list rows">
        <Specimen
          wide
          kit="TV"
          name="ClickPreference"
          file="src/ui/prefs/ClickPreference.tsx"
          note="a Settings row"
          states="interactive"
          render={(l) => <ClickPreference id={`cp-${String(l.disabled)}`} title={t('subtitles')} summary={t('enabled')} onClick={noop} disabled={l.disabled} />}
        />
        <Specimen
          wide
          kit="TV"
          name="SwitchPreference"
          file="src/ui/prefs/SwitchPreference.tsx"
          states={['default', 'on', 'hover', 'focus']}
          render={(l) => <SwitchPreference id="sp" title={t('subtitles')} summary={t('name')} value={l.on} onToggle={noop} />}
        />
        <Specimen
          wide
          kit="TV"
          name="ChoicePreference"
          file="src/ui/prefs/ChoicePreference.tsx"
          note="opens DialogPopup"
          states={['default', 'hover', 'focus']}
          render={() => (
            <ChoicePreference id="chp" title={t('subtitles')} summary={t('enabled')} options={[{ label: t('enabled') }, { label: t('disabled') }]} selectedIndex={0} onSelect={noop} />
          )}
        />
        <Specimen
          wide
          kit="TV"
          name="SliderPreference"
          file="src/ui/prefs/SliderPreference.tsx"
          states={['default', 'hover', 'focus']}
          render={() => <SliderPreference id="slp" title={t('subtitles')} summary="40" value={40} min={0} max={100} step={5} onChange={noop} />}
        />
        <Specimen
          wide
          kit="TV"
          name="ListItem"
          file="src/ui/overlays/ListItem.tsx"
          states={['default', 'on', 'hover', 'focus', 'pressed', 'disabled']}
          render={(l) => (
            <ListItem headline={t('settings')} supporting={t('name')} leading={<MaterialIcon name="settings" />} selected={l.on} disabled={l.disabled} onClick={noop} />
          )}
        />
        <Specimen
          wide
          kit="web"
          name="SettingRow"
          file="src/ui/web/SettingRow.tsx"
          note="the 'on' cell is the row after a save"
          states={['default', 'on', 'hover', 'focus']}
          render={(l) => (
            <SettingRow label={t('subtitles')} help={t('name')} saved={l.on}>
              <Switch checked onChange={noop} label={t('subtitles')} />
            </SettingRow>
          )}
        />
        <Specimen
          wide
          kit="web"
          name="SettingRow · link"
          file="src/ui/web/SettingRow.tsx"
          states={['default', 'hover', 'focus']}
          render={() => <SettingRow label={t('settings')} help={t('name')} to="/dev/gallery" />}
        />
        <Specimen
          wide
          kit="web"
          name="FormRow"
          file="src/ui/web/FormRow.tsx"
          note="the 'on' cell has an unsaved change"
          states={['default', 'on', 'hover', 'focus', 'error']}
          render={(l) => (
            <FormRow label={t('username')} help={t('name')} changed={l.on} error={l.error ? t('web_error_invalid_credentials') : null}>
              <TextInput value={t('username')} onChange={noop} label={t('username')} invalid={l.error} width={200} />
            </FormRow>
          )}
        />
        <Specimen
          wide
          kit="web"
          name="FormRow · RowValue, indent"
          file="src/ui/web/FormRow.tsx"
          render={() => (
            <FormRow label={t('library')} indent>
              <RowValue>/media/films</RowValue>
            </FormRow>
          )}
        />
        <Specimen wide kit="web" name="SwitchRow" file="src/ui/web/FormRow.tsx" states="toggle" render={(l) => <SwitchRow label={t('subtitles')} checked={l.on} onChange={noop} disabled={l.disabled} help={t('name')} />} />
        <Specimen
          wide
          kit="admin"
          name="ProviderList"
          file="src/features/admin/ui/ProviderList.tsx"
          states={['default', 'hover', 'focus']}
          render={() => (
            <ProviderList
              items={[
                { name: 'TheMovieDb', on: true },
                { name: 'OMDb', on: false },
              ]}
              onChange={noop}
              label={t('library')}
              upLabel={(n) => `${n} ↑`}
              downLabel={(n) => `${n} ↓`}
            />
          )}
        />
    </GallerySection>
  )
}
