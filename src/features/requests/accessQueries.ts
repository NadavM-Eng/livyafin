// Asking for access to Request content in server mode: the person's own ask (read again every minute while it waits, and when the page comes back into view; an approval seen here opens the page), sending it, and withdrawing it.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { qk } from '../../api/queryKeys'
import { refreshSeerr } from '../../api/seerr'
import { seerrAccessApi, type MyAccess } from '../../api/seerrAccess'

const mineKey = () => qk('seerrAccess', 'mine')

/** How long "You can request now" shows before the page reads the account again and opens (designer: 1.5 s). */
const OPEN_AFTER_MS = 1500

function useMyAccess(enabled: boolean) {
  return useQuery({
    queryKey: mineKey(),
    queryFn: () => seerrAccessApi.viewer.mine(),
    enabled,
    // a waiting ask is checked every minute while the page is open, so approval opens the page by itself
    refetchInterval: (q) => (q.state.data?.state === 'waiting' ? 60_000 : false),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
  })
}

/**
 * The person's own ask as the page shows it; `enabled` only where they cannot request (server mode, no account or no
 * permission). An approval seen happen here (the ask waited first) shows for a moment, then the account is read again
 * and the page opens; an old one (the account or the permission went away since) is a fresh start.
 */
export function useShownAccess(enabled: boolean) {
  const query = useMyAccess(enabled)
  const fetched = query.data
  const [sawWaiting, setSawWaiting] = useState(false)
  if (fetched?.state === 'waiting' && !sawWaiting) setSawWaiting(true)
  const mine = fetched?.state === 'approved' && !sawWaiting ? { ...fetched, state: 'none' as const } : fetched
  const approved = enabled && mine?.state === 'approved'
  useEffect(() => {
    if (!approved) return
    const id = setTimeout(() => void refreshSeerr(), OPEN_AFTER_MS)
    return () => clearTimeout(id)
  }, [approved])
  return { mine, isPending: query.isPending, refetch: query.refetch }
}

/** Sends the ask (with the optional note) or withdraws it; the answer replaces the cached ask. */
export function useAccessActions() {
  const qc = useQueryClient()
  const put = (m: MyAccess) => qc.setQueryData(mineKey(), m)
  const ask = useMutation({ mutationFn: (note: string) => seerrAccessApi.viewer.ask(note.trim() || undefined), onSuccess: put })
  const cancel = useMutation({ mutationFn: () => seerrAccessApi.viewer.cancel(), onSuccess: put })
  return { ask, cancel }
}
