import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getPref, setPref, usePrefs } from '../../stores/preferences'
import { THEME_LABEL_KEYS, THEME_NAMES, type ThemeName } from '../../theme/themes.gen'
import { ClickPreference } from '../../ui/prefs/ClickPreference'
import { DialogPopup, SelectedDot } from '../../ui'

function preview(theme: ThemeName) {
  document.documentElement.dataset.theme = theme
}

/**
 * Application Theme (AppPreference.ThemeColors, an AppChoicePreference): upstream's choice dialog of the 8
 * palettes (ChoicePreference.kt; choosing one commits and closes), opened on the current choice like every web choice
 * dialog. Web: a DialogPopup, so the web kit's dialog after a mouse or the keyboard and the TV's list after a finger.
 * Web addition: a live preview. Focusing or hovering an option re-themes the app until the dialog closes;
 * choosing one persists it (applied by src/app/applyPreferences).
 */
export function ThemePreference({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation()
  const current = usePrefs('themeColors')
  const [open, setOpen] = useState(false)

  const close = () => {
    preview(getPref('themeColors'))
    setOpen(false)
  }

  return (
    <>
      <ClickPreference id={id} title={title} summary={t(THEME_LABEL_KEYS[current])} onClick={() => setOpen(true)} />
      {/* focusing or hovering a palette shows it on the whole app until the dialog closes (the dialog is a portal, but
          its React events still reach this wrapper) */}
      <div style={{ display: 'contents' }} onFocus={(e) => onPalette(e.target)} onPointerOver={(e) => e.pointerType === 'mouse' && onPalette(e.target)}>
        <DialogPopup
          open={open}
          onClose={close}
          title={title}
          initialFocusIndex={THEME_NAMES.indexOf(current)}
          items={THEME_NAMES.map((name) => ({
            key: name,
            headline: t(THEME_LABEL_KEYS[name]),
            leading: <SelectedDot selected={name === current} />,
            onSelect: () => setPref('themeColors', name),
          }))}
        />
      </div>
    </>
  )
}

/** The palette of the row an event came from, if any: the rows are the palettes in order. */
function onPalette(target: EventTarget) {
  const row = target instanceof Element ? target.closest('[role^="menuitem"]') : null
  const rows = row?.closest('[role="menu"]')?.querySelectorAll('[role^="menuitem"]')
  const name = rows ? THEME_NAMES[[...rows].indexOf(row as Element)] : undefined
  if (name) preview(name)
}
