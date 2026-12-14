// The help link on the sign-in pages: "Help" in the top row and "Need help?" under the page both open the Help page for someone signed out; the one under the page is left out on the Help pages themselves.
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '../../i18n/index'
import { HelpLink } from './HelpLink'

beforeAll(async () => {
  await initI18n('en')
})
afterEach(cleanup)

function show(path: string, placement: 'top' | 'footer') {
  const router = createMemoryRouter([{ path: '*', element: <HelpLink placement={placement} /> }], { initialEntries: [path] })
  render(<RouterProvider router={router} />)
}

describe('HelpLink', () => {
  it('top row: "Help" opens the Help page from sign-in', async () => {
    show('/setup/servers', 'top')
    const link = await screen.findByRole('link', { name: 'Help' })
    expect(link.getAttribute('href')).toBe('/help?from=signin')
    expect(link.hasAttribute('data-help-link')).toBe(true)
  })

  it('under the page: "Need help?" opens the Help page from sign-in', async () => {
    show('/setup/servers', 'footer')
    const link = await screen.findByRole('link', { name: 'Need help?' })
    expect(link.getAttribute('href')).toBe('/help?from=signin')
    expect(link.hasAttribute('data-help-footer-link')).toBe(true)
  })

  it('under the page: left out on the Help pages, while the top-row link stays', async () => {
    const both = (
      <>
        <HelpLink placement="top" />
        <HelpLink placement="footer" />
      </>
    )
    render(<RouterProvider router={createMemoryRouter([{ path: '*', element: both }], { initialEntries: ['/help/watch'] })} />)
    // the top-row link shows once the help texts are loaded; the one under the page stays out
    await screen.findByRole('link', { name: 'Help' })
    expect(document.querySelector('[data-help-footer-link]')).toBeNull()
  })
})
