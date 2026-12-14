// The dev gallery's "Open" button for a pop-up or dialog: hands the pop-up its anchor while it is open (the picture script presses each in turn).
import { useState, type ReactNode } from 'react'
import styles from './GalleryPage.module.css'

export type Opened = { open: boolean; anchor: HTMLElement | null; close: () => void }

export function Opener({ name, children }: { name: string; children: (o: Opened) => ReactNode }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <>
      <button type="button" className={styles.opener} data-gallery-open={name} onClick={(e) => setAnchor(e.currentTarget)}>
        Open
      </button>
      {children({ open: anchor != null, anchor, close: () => setAnchor(null) })}
    </>
  )
}
