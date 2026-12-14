// The sign-up reads the setup pages share: whether sign-up is open here (info), and the status of the request this browser is waiting on (updated at once over the live channel, asked again every minute as a fallback).
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { isSignupError, signupApi, signupAvailable, type SignupStatus } from '../../api/signup'

export const SIGNUP_INFO_KEY = ['setup', 'signup', 'info'] as const
export const SIGNUP_STATUS_KEY = ['setup', 'signup', 'status'] as const

/** Open or closed, the fields and languages; only asked when this server has sign-up at all. */
export function useSignupInfo() {
  return useQuery({
    queryKey: SIGNUP_INFO_KEY,
    queryFn: () => signupApi.info(),
    enabled: signupAvailable(),
    staleTime: 30_000,
    retry: 1,
  })
}

/** One live stream per ticket in this tab, however many parts of the page show that request (the card, the page, a notice). */
const following = new Map<string, { users: number; stop: AbortController }>()

function followRequest(ticket: string, queryClient: QueryClient): () => void {
  let entry = following.get(ticket)
  if (!entry) {
    const stop = new AbortController()
    entry = { users: 0, stop }
    following.set(ticket, entry)
    // owner: the waiting device switches the moment the owner acts; the status is asked again, so nothing new is revealed
    void signupApi.events(ticket, () => void queryClient.invalidateQueries({ queryKey: SIGNUP_STATUS_KEY }), stop.signal).catch(() => {})
  }
  const current = entry
  current.users++
  return () => {
    current.users--
    if (current.users === 0) {
      current.stop.abort()
      following.delete(ticket)
    }
  }
}

/** The server's own rule (server/signup/routes.ts): only a waiting or an approved request can still change. */
export const requestSettled = (s: SignupStatus | 'gone' | undefined) => s !== undefined && (s === 'gone' || (s.state !== 'pending' && s.state !== 'approved'))

/** The stored request's status; 'gone' when the server no longer knows the ticket (a new link replaced it, or it was erased). */
export function useRequestStatus(ticket: string | null) {
  const queryClient = useQueryClient()
  const status = useQuery({
    // one request per browser: the ticket stays out of the key (keys show in developer tools)
    queryKey: SIGNUP_STATUS_KEY,
    queryFn: async (): Promise<SignupStatus | 'gone'> => {
      try {
        return await signupApi.status(ticket ?? '')
      } catch (e) {
        if (isSignupError(e, 'not_found')) return 'gone'
        throw e
      }
    },
    enabled: !!ticket && signupAvailable(),
    // a settled request has nothing more to say: no fallback ask either
    refetchInterval: (q) => (requestSettled(q.state.data) ? false : 60_000),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 0,
    retry: 1,
  })
  // the live stream once the first answer says the request can still change; the server closes a settled one's stream
  // at its next check, so following one would only reopen it every 30 s
  const live = !!ticket && signupAvailable() && status.data !== undefined && !requestSettled(status.data)
  useEffect(() => {
    if (!live || !ticket) return
    return followRequest(ticket, queryClient)
  }, [live, ticket, queryClient])
  return status
}
