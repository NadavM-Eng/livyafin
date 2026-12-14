// A hook for a tabbed page: the tab row hides while the open tab's content is scrolled past its first row, and a newly chosen tab starts with it shown.
import { useCallback, useState } from 'react'

/** `showTabs` for `TabbedPage`, and the `onScrolled` the open tab's grid or rows report to. */
export function useTabsCollapse(tab: string | null): { showTabs: boolean; onScrolled: (scrolled: boolean) => void } {
  // the tab that is scrolled, so another tab is never hidden by it, not even for one frame
  const [scrolledTab, setScrolledTab] = useState<string | null>(null)
  const onScrolled = useCallback((s: boolean) => setScrolledTab((cur) => (s ? tab : cur === tab ? null : cur)), [tab])
  return { showTabs: tab === null || scrolledTab !== tab, onScrolled }
}
