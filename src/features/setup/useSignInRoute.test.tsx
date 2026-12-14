// Tests that the sign-in route hook follows only an in-app after-sign-in target: an address's ?next= off this app, to the sign-in screens themselves or with a backslash never reaches the login route or the sign-in's redirect.
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { useSignInRoute } from './useSignInRoute'

function route(rawNext: string | null) {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={['/setup/users']}>{children}</MemoryRouter>
  return renderHook(
    () => ({
      route: useSignInRoute({ login: null, rawNext, people: [], visible: [], quickConnect: false, quickConnectPending: false, beforeOpen: () => undefined }),
      location: useLocation(),
    }),
    { wrapper },
  )
}

describe('useSignInRoute', () => {
  it('keeps an in-app target and carries it to the login route', () => {
    const { result } = route('/item/1?x=2')
    expect(result.current.route.next).toBe('/item/1?x=2')
    act(() => result.current.route.openPanel('Dana'))
    expect(new URLSearchParams(result.current.location.search).get('next')).toBe('/item/1?x=2')
  })

  // a tab (or newline) is dropped by the browser, so '/\t/evil.example' would be read as '//evil.example'
  it.each(['//evil.example/x', 'https://evil.example', '/\\evil.example', '/\t/evil.example', '/setup/users', 'javascript:alert(1)'])('drops %s: the sign-in goes Home, and the login route carries no target', (raw) => {
    const { result } = route(raw)
    expect(result.current.route.next).toBeNull()
    act(() => result.current.route.openPanel('Dana'))
    expect(result.current.location.pathname).toBe('/setup/login')
    expect(new URLSearchParams(result.current.location.search).has('next')).toBe(false)
  })
})
