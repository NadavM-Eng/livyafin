import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { setPref, usePrefs } from '../../stores/preferences'
import { ClickPreference } from '../../ui/prefs/ClickPreference'
import { filterLanguages, optionLabel, selectedLanguage, type LanguageOption } from './languageOptions'
import styles from './PreferredLanguagePreference.module.css'
import { MenuList, type MenuItem } from '../../ui/web/Menu'
import { SearchField } from '../../ui/web/SearchField'
import { WebDialog } from '../../ui/web/WebDialog'

export type PreferredLanguagePreferenceProps = {
  id: string
  title: string
  prefKey: 'preferredAudioLang' | 'preferredSubtitleLang'
  options: readonly LanguageOption[]
}

/** FilterableLanguagePreference: 500 ms debounce like upstream. */
const FILTER_DEBOUNCE_MS = 500

/**
 * Preferred audio / subtitle language (UserProfilePreferencesPage.kt + FilterableLanguagePreference.kt):
 * the summary is the selected option; the dialog is a title over the search box, "Use your profile setting" (with
 * the server language below it), "Any language", a line and every server culture. It opens on the first option, not
 * on the search box. Web: the web kit's dialog, search field and rows (upstream: a BasicDialog at 3dp).
 */
export function PreferredLanguagePreference({ id, title, prefKey, options }: PreferredLanguagePreferenceProps) {
  const { t } = useTranslation()
  const stored = usePrefs(prefKey)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const selected = selectedLanguage(options, stored)

  const filter = useDebouncedValue(query, FILTER_DEBOUNCE_MS)
  const shown = filterLanguages(options, filter)
  const isSelected = (o: LanguageOption) => !!selected && o.kind === selected.kind && 'value' in o && 'value' in selected && o.value === selected.value
  // a divider in the options is a line above the next language
  const rows: MenuItem[] = []
  shown.forEach((o, i) => {
    if (o.kind === 'divider') return
    rows.push({
      id: `${o.kind}:${o.value}:${i}`,
      label: o.kind === 'profile' ? t('use_user_profile') : optionLabel(o, t),
      detail: o.kind === 'profile' && o.serverName ? o.serverName : undefined,
      checked: isSelected(o),
      lineBefore: i > 0 && shown[i - 1].kind === 'divider',
      run: () => setPref(prefKey, o.value),
    })
  })

  return (
    <>
      <ClickPreference
        id={id}
        title={title}
        summary={optionLabel(selected, t)}
        onClick={() => {
          // an empty text clears the filter at once
          setQuery('')
          setOpen(true)
        }}
      />
      <WebDialog open={open} onClose={() => setOpen(false)} title={title} initialFocus={() => list.current?.querySelector<HTMLElement>('[role^="menuitem"]')}>
        <div
          className={styles.searchRow}
          // Enter or Down in the search box goes on to the first language
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== 'ArrowDown') return
            e.preventDefault()
            list.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus()
          }}
        >
          <SearchField value={query} onChange={setQuery} label={t('search')} width={432} className={styles.search} inputRef={search} />
        </div>
        <MenuList
          ref={list}
          label={title}
          close={() => setOpen(false)}
          items={rows}
          // Up from the first language goes back to the search box
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' || e.target !== list.current?.querySelector('[role^="menuitem"]')) return
            e.preventDefault()
            search.current?.focus()
          }}
        />
      </WebDialog>
    </>
  )
}
