// The gallery's text and value fields: the TV kit's TextField, SearchField, PasswordField and Slider beside the web kit's TextInput, NumberField, SearchField, TimeField, Field (also with its own input), TagRow and PictureDrop.
import { useTranslation } from 'react-i18next'
import { Field } from '../../../ui/web/Field'
import { NumberField } from '../../../ui/web/NumberField'
import { PictureDrop } from '../../../features/admin/ui/PictureDrop'
import { SearchField as AdminSearchField } from '../../../ui/web/SearchField'
import { TagRow } from '../../../features/admin/ui/TagRow'
import { TextInput } from '../../../ui/web/TextInput'
import { TimeField } from '../../../ui/web/TimeField'
import { dpCss } from '../../../theme/scale'
import { PasswordField } from '../../../ui/inputs/PasswordField'
import { SearchField } from '../../../ui/inputs/SearchField'
import { Slider } from '../../../ui/inputs/Slider'
import { TextField } from '../../../ui/inputs/TextField'
import { GallerySection } from './GallerySection'
import { Specimen } from './Specimen'

const noop = () => {}

export function FieldsSection() {
  const { t } = useTranslation()
  const problem = t('web_error_invalid_credentials')
  return (
    <GallerySection id="fields" title="Text and value fields">
      <Specimen
        kit="TV"
        name="TextField"
        file="src/ui/inputs/TextField.tsx"
        states="field"
        render={(l) => <TextField value="" onChange={noop} label={t('username')} placeholder={t('username')} disabled={l.disabled} invalid={l.error} />}
      />
      <Specimen kit="TV" name="SearchField" file="src/ui/inputs/SearchField.tsx" states="field" render={(l) => <SearchField value="" onChange={noop} onSearch={noop} label={t('search')} placeholder={t('search')} disabled={l.disabled} invalid={l.error} />} />
      <Specimen
        kit="web"
        name="Field · its own input"
        file="src/ui/web/Field.tsx"
        note="sign-up, reset, account; the input is the caller's"
        states={['default', 'hover', 'focus', 'error']}
        render={(l) => (
          <Field id={`ff-${String(l.error)}`} label={t('username')} error={l.error ? problem : null} help={t('name')}>
            {(wiring) => <input {...wiring} defaultValue={t('username')} />}
          </Field>
        )}
      />
      <Specimen
        kit="TV"
        name="PasswordField"
        file="src/ui/inputs/PasswordField.tsx"
        states={['default', 'hover', 'focus', 'error']}
        render={(l) => <PasswordField label={t('password')} value="password" onChange={noop} error={l.error ? problem : null} />}
      />
      <Specimen wide kit="TV" name="Slider" file="src/ui/inputs/Slider.tsx" states="interactive" render={(l) => <Slider value={40} min={0} max={100} onChange={noop} label={t('subtitles')} disabled={l.disabled} />} />
      <Specimen
        kit="web"
        name="TextInput"
        file="src/ui/web/TextInput.tsx"
        states="field"
        render={(l) => <TextInput value={t('username')} onChange={noop} label={t('username')} disabled={l.disabled} invalid={l.error} />}
      />
      <Specimen
        kit="web"
        name="TextInput · mono, clearable, unit"
        file="src/ui/web/TextInput.tsx"
        render={() => (
          <>
            <TextInput value="/media/films" onChange={noop} label={t('library')} mono width={200} />
            <TextInput value={t('search')} onChange={noop} label={t('search')} clearable width={200} />
            <TextInput value="8096" onChange={noop} label={t('name')} unit="px" width={160} />
          </>
        )}
      />
      <Specimen
        kit="web"
        name="NumberField"
        file="src/ui/web/NumberField.tsx"
        states="field"
        render={(l) => <NumberField value={12} onChange={noop} label={t('name')} unit="GB" width={160} disabled={l.disabled} invalid={l.error} />}
      />
      <Specimen
        kit="web"
        name="SearchField"
        file="src/ui/web/SearchField.tsx"
        states={['default', 'hover', 'focus']}
        render={() => <AdminSearchField value="" onChange={noop} label={t('search')} width={240} />}
      />
      <Specimen
        kit="web"
        name="TimeField"
        file="src/ui/web/TimeField.tsx"
        note="its list opens on a click"
        states={['default', 'hover', 'focus', 'error']}
        render={(l) => <TimeField value={16.5} onChange={noop} label={t('name')} invalid={l.error} />}
      />
      <Specimen
        kit="web"
        name="Field"
        file="src/ui/web/Field.tsx"
        note="with FieldError"
        states={['default', 'error']}
        render={(l) => (
          <Field label={t('username')} help={l.error ? undefined : t('name')} error={l.error ? problem : undefined}>
            <TextInput value={t('username')} onChange={noop} label={t('username')} invalid={l.error} width={260} />
          </Field>
        )}
      />
      <Specimen
        kit="admin"
        name="TagRow"
        file="src/features/admin/ui/TagRow.tsx"
        render={() => <TagRow value={[t('subtitles'), t('library')]} onChange={noop} label={t('title')} noneLabel={t('none')} addLabel={t('more')} removeLabel={(tag) => `${t('remove')} ${tag}`} />}
      />
      <Specimen
        kit="admin"
        name="PictureDrop"
        file="src/features/admin/ui/PictureDrop.tsx"
        states={['default', 'hover', 'focus']}
        render={() => <PictureDrop onFile={noop} style={{ width: dpCss(240) }} />}
      />
    </GallerySection>
  )
}
