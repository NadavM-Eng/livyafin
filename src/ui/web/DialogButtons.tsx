// The button row at the end of an admin dialog (quiet Cancel first, main action last), as the frame draws it; a form puts it inside itself so Enter still submits.
import type { ReactNode } from 'react'
import styles from './WebDialog.module.css'

export function DialogButtons({ children }: { children: ReactNode }) {
  return (
    <div className={styles.buttons} data-web-dialog-buttons>
      {children}
    </div>
  )
}
