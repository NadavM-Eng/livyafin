// The gallery's icons: the TV kit's filled MaterialIcon beside the web kit's stroke LineIcon, one column per meaning, then every LineIcon glyph.
import { GLYPHS, type GlyphName } from '../../../ui/web/glyphs'
import { LineIcon } from '../../../ui/web/LineIcon'
import { MaterialIcon, type MaterialIconName } from '../../../ui/icons/MaterialIcon'
import { GallerySection } from './GallerySection'
import { Specimen } from './Specimen'
import styles from './GalleryPage.module.css'

/** The same meaning in both sets, where the set has it. */
const MEANINGS: readonly { material?: MaterialIconName; line?: GlyphName }[] = [
  { material: 'check', line: 'check' },
  { material: 'close', line: 'close' },
  { material: 'info', line: 'info' },
  { material: 'warning', line: 'warn' },
  { material: 'search', line: 'search' },
  { material: 'refresh', line: 'refresh' },
  { material: 'settings', line: 'settings' },
  { material: 'add', line: 'plus' },
  { material: 'delete', line: 'trash' },
  { material: 'chevron_right', line: 'chevronEnd' },
  { material: 'home', line: 'home' },
  { material: 'play_arrow', line: 'playFilled' },
]

export function IconsSection() {
  return (
    <GallerySection id="icons" title="Icons">
      <Specimen kit="TV" name="MaterialIcon" file="src/ui/icons/MaterialIcon.tsx" render={() => MEANINGS.map((n, i) => <span key={i} className={styles.icon}>{n.material && <MaterialIcon name={n.material} />}</span>)} />
      <Specimen kit="web" name="LineIcon" file="src/ui/web/LineIcon.tsx" render={() => MEANINGS.map((n, i) => <span key={i} className={styles.icon}>{n.line && <LineIcon name={n.line} size={24} />}</span>)} />
      <Specimen
        kit="web"
        name="LineIcon · every glyph"
        file="src/ui/web/glyphs.tsx"
        render={() =>
          (Object.keys(GLYPHS) as GlyphName[]).map((g) => (
            <span key={g} className={styles.icon} data-tip={g}>
              <LineIcon name={g} size={24} />
            </span>
          ))
        }
      />
    </GallerySection>
  )
}
