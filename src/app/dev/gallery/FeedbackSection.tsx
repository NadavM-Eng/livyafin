// The gallery's messages, tips and states: the TV kit's ErrorMessage, FormBanner and spinner beside the admin kit's tooltips, notices, empty and error states, badges, progress, the Save bar and the danger strip.
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { AdminForbidden } from '../../../features/admin/ui/AdminForbidden'
import { Avatar } from '../../../features/admin/ui/Avatar'
import { Badge, type BadgeTone } from '../../../features/admin/ui/Badge'
import { BlockEmpty, BlockError, BlockLoading } from '../../../features/admin/ui/BlockStates'
import { DangerStrip } from '../../../features/admin/ui/DangerStrip'
import { EmptyState } from '../../../features/admin/ui/EmptyState'
import { HelpMark } from '../../../ui/web/HelpMark'
import { notice, type NoticeKind } from '../../../features/admin/ui/notices'
import { ProgressBar2 } from '../../../features/admin/ui/ProgressBar2'
import { SaveBar } from '../../../features/admin/ui/SaveBar'
import { CircularProgress } from '../../../ui/feedback/CircularProgress'
import { ErrorMessage } from '../../../ui/feedback/ErrorMessage'
import { FormBanner } from '../../../ui/inputs/FormBanner'
import { CheckBox } from '../../../ui/web/CheckBox'
import { GallerySection } from './GallerySection'
import { Specimen } from './Specimen'
import styles from './GalleryPage.module.css'

const TONES: readonly BadgeTone[] = ['neutral', 'ok', 'warn', 'err', 'pri']
const KINDS: readonly NoticeKind[] = ['ok', 'info', 'warn', 'error', 'working']
const noop = () => {}

export function FeedbackSection() {
  const { t } = useTranslation()
  return (
    <GallerySection id="feedback" title="Tips, notices and states">
      <Specimen
        kit="web"
        name="HelpMark + data-tip (TipLayer)"
        file="src/ui/web/HelpMark.tsx"
        note="the tip shows after 0.3 s of hover or at once on focus"
        states={['default', 'hover', 'focus']}
        render={() => (
          <>
            <HelpMark text={t('delete_item')} title={t('settings')} />
            <span data-tip={t('delete_item')}>
              <WebButton kind="outline" onClick={noop}>
                {t('more')}
              </WebButton>
            </span>
          </>
        )}
      />
      <Specimen
        kit="web"
        name="CheckBox · tip"
        file="src/ui/web/CheckBox.tsx"
        note="a disabled row's reason (the calendar's My requests)"
        states={['default', 'hover', 'focus']}
        render={() => (
          <CheckBox checked={false} disabled onChange={noop} tip={t('delete_item')}>
            {t('subtitles')}
          </CheckBox>
        )}
      />
      <Specimen
        kit="admin"
        name="NoticeStack (notice())"
        file="src/features/admin/ui/NoticeStack.tsx"
        note="bottom centre of the window"
        render={() =>
          KINDS.map((k) => (
            <button key={k} type="button" className={styles.opener} data-gallery-open={`notice-${k}`} onClick={() => notice(t('delete_item'), { kind: k })}>
              {k}
            </button>
          ))
        }
      />
      <Specimen kit="TV" name="FormBanner" file="src/ui/inputs/FormBanner.tsx" note="a form's problem line" render={() => <FormBanner>{t('web_error_invalid_credentials')}</FormBanner>} />
      <Specimen
        wide
        kit="TV"
        name="ErrorMessage"
        file="src/ui/feedback/ErrorMessage.tsx"
        render={() => <ErrorMessage title={t('unknown')} message={t('web_error_invalid_url')} action={<WebButton onClick={noop}>{t('retry')}</WebButton>} />}
      />
      <Specimen kit="TV" name="CircularProgress" file="src/ui/feedback/CircularProgress.tsx" render={() => <CircularProgress />} />
      <Specimen
        wide
        kit="admin"
        name="EmptyState"
        file="src/features/admin/ui/EmptyState.tsx"
        render={() => <EmptyState icon="search" title={t('none')} hint={t('name')} action={<WebButton onClick={noop}>{t('retry')}</WebButton>} />}
      />
      <Specimen
        wide
        kit="admin"
        name="BlockLoading, BlockEmpty, BlockError"
        file="src/features/admin/ui/BlockStates.tsx"
        render={() => (
          <>
            <BlockLoading rows={2} />
            <BlockEmpty text={t('none')} />
            <BlockError onRetry={noop} reason={t('web_error_invalid_url')} />
          </>
        )}
      />
      <Specimen wide kit="admin" name="AdminForbidden" file="src/features/admin/ui/AdminForbidden.tsx" render={() => <AdminForbidden />} />
      <Specimen
        kit="admin"
        name="Badge"
        file="src/features/admin/ui/Badge.tsx"
        render={() =>
          TONES.map((tone) => (
            <Badge key={tone} tone={tone}>
              {tone}
            </Badge>
          ))
        }
      />
      <Specimen
        kit="admin"
        name="Avatar"
        file="src/features/admin/ui/Avatar.tsx"
        render={() => (
          <>
            <Avatar name="Alpha" id={'a'.repeat(32)} />
            <Avatar name="Bravo" id={'b'.repeat(32)} />
          </>
        )}
      />
      <Specimen
        wide
        kit="admin"
        name="ProgressBar2"
        file="src/features/admin/ui/ProgressBar2.tsx"
        render={() => (
          <>
            <ProgressBar2 value={40} transcoded={70} label={t('play')} />
            <ProgressBar2 value={60} tone="error" label={t('play')} />
          </>
        )}
      />
      {[
        { name: 'SaveBar · changes', props: { changeCount: 2, names: [t('subtitles'), t('library')] } },
        { name: 'SaveBar · saving', props: { changeCount: 2, busy: true } },
        { name: 'SaveBar · failed', props: { changeCount: 2, error: t('web_error_invalid_url') } },
      ].map((s) => (
        <Specimen key={s.name} wide kit="admin" name={s.name} file="src/features/admin/ui/SaveBar.tsx" render={() => <SaveBar dirty onSave={noop} onDiscard={noop} {...s.props} />} />
      ))}
      <Specimen
        wide
        kit="admin"
        name="DangerStrip"
        file="src/features/admin/ui/DangerStrip.tsx"
        render={() => <DangerStrip title={t('delete')} body={t('delete_item')} action={t('delete')} onAction={noop} name="gallery" />}
      />
    </GallerySection>
  )
}
