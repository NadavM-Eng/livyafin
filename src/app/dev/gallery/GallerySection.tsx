// One group of the dev gallery (all buttons, all switches…), with an id the page's contents link to.
import type { ReactNode } from 'react'
import styles from './GalleryPage.module.css'

export function GallerySection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  )
}
