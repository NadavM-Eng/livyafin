// DEV ONLY (registered in routes.tsx under import.meta.env.DEV): the component gallery, every web-kit, admin-panel and web-used TV-kit component in all its states, grouped so the kits' duplicates sit side by side.
import '../../../features/admin/ui/adminKit.css'
import { useEffect } from 'react'
import { NoticeStack } from '../../../features/admin/ui/NoticeStack'
import { TipLayer } from '../../../ui/web/TipLayer'
import { useAdminTexts } from '../../../i18n/useAdminTexts'
import { ButtonsSection } from './ButtonsSection'
import { DialogsSection } from './DialogsSection'
import { FeedbackSection } from './FeedbackSection'
import { FieldsSection } from './FieldsSection'
import { forceStates } from './forcedStates'
import { IconsSection } from './IconsSection'
import { MenusSection } from './MenusSection'
import { RowsSection } from './RowsSection'
import { TablesSection } from './TablesSection'
import { TogglesSection } from './TogglesSection'
import styles from './GalleryPage.module.css'

const CONTENTS = [
  ['buttons', 'Buttons'],
  ['toggles', 'Switches'],
  ['fields', 'Fields'],
  ['menus', 'Menus'],
  ['dialogs', 'Dialogs'],
  ['rows', 'Rows'],
  ['tables', 'Tables'],
  ['feedback', 'Tips and states'],
  ['icons', 'Icons'],
] as const

export default function GalleryPage() {
  // the admin kit's words load on demand, as on the admin pages
  const textsReady = useAdminTexts()
  useEffect(() => {
    forceStates(document)
    // a style sheet added or changed later (a CSS edit while the page is open) gets its copies too
    const watch = new MutationObserver(() => forceStates(document))
    watch.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => watch.disconnect()
  }, [])
  if (!textsReady) return null
  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Component gallery (dev only)</h1>
        <p className={styles.lead}>
          Kits: TV = src/ui (the TV look), web = src/ui/web (the web kit), admin = src/features/admin/ui (the admin panel's tables and panels). The hover, focus and pressed cells are forced, so each picture shows every state
          (a forced cell lights every control in it); the language switch is under Switches.
        </p>
        <nav className={styles.contents}>
          {CONTENTS.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
      </header>
      <ButtonsSection />
      <TogglesSection />
      <FieldsSection />
      <MenusSection />
      <DialogsSection />
      <RowsSection />
      <TablesSection />
      <FeedbackSection />
      <IconsSection />
      <TipLayer />
      <NoticeStack />
    </main>
  )
}
