// The gallery's buttons: the TV kit's Button, TextButton and IconButton (TV-look pages) and the web kit's WebButton, RowAction and PanelLink, every kind in every state.
import { useTranslation } from 'react-i18next'
import { WebButton, type WebButtonKind } from '../../../ui/web/WebButton'
import { RowAction } from '../../../ui/web/FormRow'
import { LineIcon } from '../../../ui/web/LineIcon'
import { PanelLink } from '../../../features/admin/ui/PanelLink'
import { Button } from '../../../ui/buttons/Button'
import { IconButton } from '../../../ui/buttons/IconButton'
import { TextButton } from '../../../ui/buttons/TextButton'
import { MaterialIcon } from '../../../ui/icons/MaterialIcon'
import { GallerySection } from './GallerySection'
import { Specimen } from './Specimen'

const KINDS: readonly WebButtonKind[] = ['default', 'primary', 'danger', 'outline', 'text', 'textMuted', 'textDanger']
const noop = () => {}

export function ButtonsSection() {
  const { t } = useTranslation()
  return (
    <GallerySection id="buttons" title="Buttons">
      <Specimen kit="TV" name="Button" file="src/ui/buttons/Button.tsx" states="interactive" render={(l) => <Button disabled={l.disabled}>{t('play')}</Button>} />
      <Specimen kit="TV" name="TextButton" file="src/ui/buttons/TextButton.tsx" states="interactive" render={(l) => <TextButton disabled={l.disabled}>{t('cancel')}</TextButton>} />
      <Specimen
        kit="TV"
        name="IconButton"
        file="src/ui/buttons/IconButton.tsx"
        states="interactive"
        render={(l) => <IconButton icon={<MaterialIcon name="settings" />} label={t('settings')} disabled={l.disabled} />}
      />
      {KINDS.map((k) => (
        <Specimen
          key={k}
          kit="web"
          name={`WebButton · ${k}`}
          file="src/ui/web/WebButton.tsx"
          states="interactive"
          render={(l) => (
            <WebButton kind={k} disabled={l.disabled} onClick={noop}>
              {k === 'danger' || k === 'textDanger' ? t('delete') : k === 'primary' ? t('save') : t('cancel')}
            </WebButton>
          )}
        />
      ))}
      <Specimen
        kit="web"
        name="WebButton · icon, loading"
        file="src/ui/web/WebButton.tsx"
        render={() => (
          <>
            <WebButton icon label={t('settings')} onClick={noop}>
              <LineIcon name="settings" />
            </WebButton>
            <WebButton kind="primary" loading onClick={noop}>
              {t('save')}
            </WebButton>
          </>
        )}
      />
      <Specimen
        kit="web"
        name="WebButton · sizes, full width"
        file="src/ui/web/WebButton.tsx"
        note="32 in notices and pop-up heads, 48 in phone sheets"
        render={() => (
          <>
            {([32, 40, 48] as const).map((z) => (
              <WebButton key={z} kind="outline" size={z} onClick={noop}>
                {t('filter')}
              </WebButton>
            ))}
            <WebButton kind="text" icon size={32} label={t('settings')} onClick={noop}>
              <LineIcon name="close" />
            </WebButton>
            <WebButton kind="primary" fullWidth onClick={noop}>
              {t('save')}
            </WebButton>
          </>
        )}
      />
      <Specimen kit="web" name="RowAction" file="src/ui/web/FormRow.tsx" states="interactive" render={(l) => <RowAction onClick={noop} disabled={l.disabled}>{t('remove')}</RowAction>} />
      <Specimen kit="admin" name="PanelLink" file="src/features/admin/ui/PanelLink.tsx" states={['default', 'hover', 'focus']} render={() => <PanelLink to="/dev/gallery">{t('more')}</PanelLink>} />
    </GallerySection>
  )
}
