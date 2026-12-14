// The waiting device follows its request live only while the request can still change: a refused, expired or finished one opens no stream and stops asking.
// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAppConfig } from '../../api/config'
import type { SignupStatus } from '../../api/signup'

const status = vi.fn<() => Promise<SignupStatus>>()
const events = vi.fn(() => new Promise<void>(() => undefined))
vi.mock('../../api/signup', async (orig) => ({
  ...(await orig<typeof import('../../api/signup')>()),
  signupApi: { status: () => status(), events: () => events() },
}))
const { requestSettled, useRequestStatus } = await import('./useSignupQueries')

const of = (state: SignupStatus['state']): SignupStatus => ({ kind: 'signup', state, username: null, linkExpired: false, linkAsked: false })
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

beforeEach(() => setAppConfig({ signup: true }))
afterEach(() => {
  setAppConfig({})
  vi.clearAllMocks()
})

describe('useRequestStatus', () => {
  it('follows a waiting request live once its first answer is in', async () => {
    status.mockResolvedValue(of('pending'))
    const { result } = renderHook(() => useRequestStatus('ticket-0123456789abcdef'), { wrapper })
    await waitFor(() => expect(result.current.data).toMatchObject({ state: 'pending' }))
    await waitFor(() => expect(events).toHaveBeenCalledTimes(1))
  })

  it('opens no stream for a request that can no longer change', async () => {
    status.mockResolvedValue(of('rejected'))
    const { result } = renderHook(() => useRequestStatus('ticket-0123456789abcdef'), { wrapper })
    await waitFor(() => expect(result.current.data).toMatchObject({ state: 'rejected' }))
    await new Promise((r) => setTimeout(r, 20))
    expect(events).not.toHaveBeenCalled()
  })

  it("settled is the server's rule: only waiting and approved can still change", () => {
    expect([undefined, 'gone', of('pending'), of('approved'), of('rejected')].map((s) => requestSettled(s as SignupStatus | 'gone' | undefined))).toEqual([false, true, false, false, true])
  })
})
