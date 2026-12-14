// "Needs attention" as a dialog the attention tile opens (board S-Overview-Users): one line per problem (severity dot, what, the detail under it, where it is fixed with a chevron), each line a link to that place when it is built; Close.
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import styles from './AttentionDialog.module.css'
import { useAttentionLines } from './useAttentionLines'
import { BlockEmpty, BlockLoading } from '../ui/BlockStates'

export function AttentionDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { lines, isPending } = useAttentionLines()
  return (
    <WebDialog
      open
      onClose={onClose}
      title={t('web_admin_overview_attention')}
      icon="attention"
      size="form"
      marker="admin-attention-dialog"
      buttons={
        <WebButton kind="primary" onClick={onClose}>
          {t('web_admin_overview_attention_close')}
        </WebButton>
      }
    >
      {isPending && lines.length === 0 ? (
        <BlockLoading />
      ) : lines.length === 0 ? (
        <BlockEmpty text={t('web_admin_overview_attention_empty')} />
      ) : (
        <ul className={styles.list}>
          {lines.map((line) => {
            const content = (
              <>
                <span className={styles.dot} data-tone={line.tone} role="img" aria-label={t(`web_admin_overview_tone_${line.tone}`)} />
                <span className={styles.text}>
                  <span className={styles.title} dir="auto" data-tip={line.title} data-tip-when="overflow">
                    {line.title}
                  </span>
                  {line.detail && (
                    <span className={styles.detail} dir="auto" data-tip={line.detail} data-tip-when="overflow">
                      {line.detail}
                    </span>
                  )}
                </span>
                <span className={styles.kind}>{line.kind}</span>
                <svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M10 6l6 6-6 6" />
                </svg>
              </>
            )
            return (
              <li key={line.id} data-admin-row>
                <Link to={line.href} className={styles.line} onClick={onClose} data-focusable data-admin-attention={line.id}>
                  {content}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </WebDialog>
  )
}
