// The Seerr provider of the main search page's "Discover" results (src/features/search/searchExtensions.ts,
// upstream SearchViewModel.searchSeerr): page 1 of Seerr's search, movies and TV only, as ready card props.
import { searchTitles, useSeerrStore } from '../../api/seerr'
import { getSession } from '../../api/session'
import { i18next } from '../../i18n'
import { registerSearchDiscoverProvider, type SearchDiscoverResult } from '../search/searchExtensions'
import { itemDestinationHref } from '../common/requests/links'
import { discoverCardProps } from './seerrText'

/** Installs the provider app-wide (idempotent per call site; returns the uninstaller). */
export function installSearchDiscoverProvider(): () => void {
  return registerSearchDiscoverProvider({
    subscribe: (onChange) =>
      useSeerrStore.subscribe((s, prev) => {
        if (s.status !== prev.status || s.user?.id !== prev.user?.id || s.settings !== prev.settings) onChange()
      }),
    isActive: () => useSeerrStore.getState().status === 'linked',
    cacheKey: () => {
      const s = useSeerrStore.getState()
      return `${s.sessionKey ?? ''}:${s.user?.id ?? ''}:${s.settings?.cacheImages ? 1 : 0}`
    },
    search: async (query, signal) => {
      const settings = useSeerrStore.getState().settings
      const ctx = { jellyfinBaseUrl: getSession()?.api.basePath ?? null, settings }
      const t = (k: string, o?: Record<string, unknown>) => (o ? i18next.t(k, o) : i18next.t(k))
      return (await searchTitles(ctx, query.trim(), signal)).map(
        (i): SearchDiscoverResult => ({ key: `${i.type}:${i.id}`, href: itemDestinationHref(i), card: discoverCardProps(i, t) }),
      )
    },
  })
}
