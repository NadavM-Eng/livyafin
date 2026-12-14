// Seerr (Jellyseerr/Overseerr) integration: the client of our server's Request content routes, the person's standing
// there, and the query hooks behind Discover. The shell shows the Discover drawer entry when `useSeerrConfigured()` is true.
export { seerrProxyPath, SeerrError, isAuthError } from './client'
export { seerrApi, requestRefusal, type RequestRefusal } from './endpoints'
export { seerrRead } from './libraryCheck'
export * from './types'
export * from './permissions'
export * from './status'
export * from './items'
export * from './filter'
export * from './queries'
export {
  useSeerrConfigured,
  useSeerrSession,
  useSeerrStore,
  ensureSeerrBinding,
  refreshSeerr,
  type SeerrStatus,
} from './session'
