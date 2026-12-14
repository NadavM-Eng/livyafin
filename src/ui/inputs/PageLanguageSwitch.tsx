// The עברית | English switch in the top row of the sign-in, sign-up and reset pages: applies at once and is remembered in this browser (decision: a prominent language switch; placement: designer, boards SI and SU).
import { useTranslation } from 'react-i18next'
import { chooseLanguage, LOCALES } from '../../i18n/index'
import { ChipGroup } from '../web/ChipGroup'
import styles from './PageLanguageSwitch.module.css'

/** The pair the owner asked for; English left, עברית right, in every page direction (designer, flow test G08). */
const PAGE_LANGUAGES = ['en', 'he'] as const

export function PageLanguageSwitch() {
  const { t, i18n } = useTranslation()
  const current = i18n.language.split('-')[0]
  return (
    // English first in every page direction; no word label and no globe (owner): each language's name in its own script
    <div className={styles.page} data-page-language dir="ltr">
      <ChipGroup
        label={t('web_page_language')}
        options={PAGE_LANGUAGES.map((tag) => ({ value: tag, lang: tag, label: LOCALES.find((l) => l.tag === tag)?.nativeName ?? tag }))}
        value={current}
        onChange={(tag) => void chooseLanguage(tag)}
      />
    </div>
  )
}
