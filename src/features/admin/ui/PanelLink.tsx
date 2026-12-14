// The quiet link at a panel head's end ("All tasks", "All plays", "All sign-ins"): one look on every page.
import type { ReactNode } from 'react'
import { WebButton } from '../../../ui/web/WebButton'
import styles from './PanelLink.module.css'

export function PanelLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <WebButton kind="text" to={to} className={styles.link}>
      {children}
    </WebButton>
  )
}
