import { QueryClient } from '@tanstack/react-query'
import { refetchOnReturn } from './refreshOnReturn'
import { httpStatus } from '../lib/errors'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      // Retry once, but never on client errors (401 is handled globally, 404 is final).
      retry: (count, err) => {
        const s = httpStatus(err)
        if (s != null && s >= 400 && s < 500) return false
        return count < 1
      },
      // back on the tab or window: what is on screen and stale is read again in place (src/api/refreshOnReturn.ts)
      refetchOnWindowFocus: refetchOnReturn,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
})
