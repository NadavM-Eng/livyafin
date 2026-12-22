// @vitest-environment jsdom
// The sign-up page while another server is picked: a request waiting on the site's own server never runs there (its new password would go to the wrong server).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, expect, it, vi } from 'vitest'
import { setAppConfig } from '../../api/config'
import { initI18n } from '../../i18n'
import { useSessionStore } from '../../stores/session'
import SignUpPage from './SignUpPage'
import { storeRequest } from './signupStore'

vi.mock('./RequestFlow', () => ({ RequestFlow: () => <div>the request</div> }))
beforeAll(() => initI18n('en'))

const HOME = { id: 'a'.repeat(32), name: 'Home', url: 'https://home.test', version: null, lastUsed: null }
const OTHER = { id: 'b'.repeat(32), name: 'Other', url: 'https://other.test', version: null, lastUsed: null }

it.each([
  [HOME, 'the request'],
  [OTHER, 'the server list'],
])('with $name picked shows %s', (picked, shown) => {
  setAppConfig({ serverUrl: HOME.url, otherServers: true, signup: true })
  storeRequest({ ticket: 't'.repeat(43), kind: 'signup', askedName: 'tester', language: null, sentAt: null })
  useSessionStore.setState({ servers: { [HOME.id]: HOME, [OTHER.id]: OTHER }, presetServerId: HOME.id, selectedServerId: picked.id })
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/signup']}>
        <Routes>
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/setup/servers" element={<div>the server list</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByText(shown)).toBeTruthy()
  unmount()
})
