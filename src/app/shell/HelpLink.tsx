// The link to the picture guides on the sign-in pages: "Help" in the top row on wider screens, "Need help?" under the page on phones (the top row has no room there); the one under the page is hidden on the Help pages themselves.
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { nav } from '../nav'
import { HelpIcon } from '../../features/help/HelpIcon'
import styles from './HelpLink.module.css'
import { useHelpTexts } from '../../features/help/helpTexts'

export function HelpLink({ placement }: { placement: 'top' | 'footer' }) {
  const { t } = useTranslation()
  const ready = useHelpTexts()
  const onHelp = useLocation().pathname.startsWith('/help')
  if (!ready) return null
  if (placement === 'top') {
    return (
      <Link className={`${styles.link} ${styles.top}`} to={nav.help(true)} aria-label={t('web_help_link')} data-focusable data-help-link>
        <HelpIcon name="help" size={22} strokeWidth={1.9} />
        <span>{t('web_help_link')}</span>
      </Link>
    )
  }
  if (onHelp) return null
  return (
    <p className={styles.footer}>
      <Link className={styles.link} to={nav.help(true)} data-focusable data-help-footer-link>
        <HelpIcon name="help" size={20} strokeWidth={1.9} />
        {t('web_help_need_help')}
      </Link>
    </p>
  )
}
