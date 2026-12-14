// The tabs in an admin page's top bar: one subject's addresses (Devices, Maintenance, Plugins), the current one marked.
import { NavLink } from 'react-router'
import styles from './PageTabs.module.css'

export type PageTab = {
  to: string
  label: string
  /** Current only on this exact address, not on the addresses under it. */
  end?: boolean
  /** `data-admin-tab`, for tests and pictures. */
  marker: string
}

export function PageTabs({ label, tabs }: { label: string; tabs: readonly PageTab[] }) {
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map((tab) => (
        <NavLink key={tab.marker} to={tab.to} end={tab.end} className={styles.tab} data-focusable data-admin-tab={tab.marker}>
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
