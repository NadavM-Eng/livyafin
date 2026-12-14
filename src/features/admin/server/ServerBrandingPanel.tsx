// The Server page's Branding panel (board P-Server): the splash screen (on or off, replace or remove at once), the sign-in disclaimer, and custom CSS edited in a dialog.
import type { BrandingOptionsDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSplash } from '../api/server'
import type { DraftPart } from '../api/useDraft'
import { Confirm } from '../../../ui/web/Confirm'
import { FormRow, RowAction, RowValue } from '../../../ui/web/FormRow'
import { notice } from '../ui/notices'
import { Panel } from '../ui/Panel'
import { TextInput } from '../../../ui/web/TextInput'
import { CssDialog } from './CssDialog'
import { countCssRules } from './serverModel'
import { SplashDialog } from './SplashDialog'
import { Switch } from '../../../ui/inputs/Switch'

export function ServerBrandingPanel({ branding }: { branding: DraftPart<BrandingOptionsDto> }) {
  const { t } = useTranslation()
  const splash = useSplash()
  const [dialog, setDialog] = useState<null | 'css' | 'removeSplash' | 'splash'>(null)
  const b = branding.value
  const cssRules = countCssRules(b.CustomCss)
  return (
    <Panel name="branding" title={t('web_admin_server_branding')}>
      <div>
        <FormRow label={t('web_admin_server_splash')} changed={branding.changed('SplashscreenEnabled')} field="SplashscreenEnabled">
          <Switch label={t('web_admin_server_splash')} checked={b.SplashscreenEnabled === true} onChange={(x) => branding.set('SplashscreenEnabled', x)} />
          <RowAction onClick={() => setDialog('splash')} disabled={splash.upload.isPending} name="replace-splash">
            {t('web_admin_server_replace')}
          </RowAction>
          <RowAction onClick={() => setDialog('removeSplash')} disabled={splash.remove.isPending} danger name="remove-splash">
            {t('web_admin_server_remove')}
          </RowAction>
        </FormRow>
        <FormRow label={t('web_admin_server_disclaimer')} changed={branding.changed('LoginDisclaimer')} field="LoginDisclaimer">
          <TextInput value={b.LoginDisclaimer ?? ''} onChange={(x) => branding.set('LoginDisclaimer', x)} label={t('web_admin_server_disclaimer')} width={300} maxLength={500} />
        </FormRow>
        <FormRow label={t('web_admin_server_css')} changed={branding.changed('CustomCss')} field="CustomCss">
          <RowValue>{cssRules === 0 ? t('web_admin_server_css_none') : t('web_admin_server_css_rules', { count: cssRules })}</RowValue>
          <RowAction onClick={() => setDialog('css')} name="edit-css">
            {t('web_admin_server_edit')}
          </RowAction>
        </FormRow>
      </div>
      <Confirm
        open={dialog === 'removeSplash'}
        tone="danger"
        title={t('web_admin_server_remove_splash_title')}
        body={t('web_admin_server_remove_splash_body')}
        confirmLabel={t('web_admin_server_remove')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null)
          splash.remove.mutate(undefined, { onSuccess: () => notice(t('web_admin_server_splash_removed')) })
        }}
      />
      <SplashDialog
        open={dialog === 'splash'}
        busy={splash.upload.isPending}
        onClose={() => setDialog(null)}
        onUpload={(f) =>
          splash.upload.mutate(f, {
            onSuccess: () => {
              setDialog(null)
              notice(t('web_admin_server_splash_saved'))
            },
          })
        }
      />
      <CssDialog
        open={dialog === 'css'}
        value={b.CustomCss ?? ''}
        onClose={() => setDialog(null)}
        onDone={(css) => {
          branding.set('CustomCss', css)
          setDialog(null)
        }}
      />
    </Panel>
  )
}
