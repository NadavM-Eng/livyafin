// The web button: a button with a pop-up says whether it is open (a disclosure's own aria-expanded is kept), and its hint is the app's tooltip (data-tip), never the browser's title.
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { WebButton } from './WebButton'

afterEach(cleanup)

it('keeps the caller’s aria-expanded, and sets it from `open` only for a pop-up button', () => {
  render(
    <>
      <WebButton aria-expanded={false}>disclosure</WebButton>
      <WebButton aria-haspopup="menu" open>
        menu
      </WebButton>
      <WebButton>plain</WebButton>
    </>,
  )
  expect(screen.getByRole('button', { name: 'disclosure' }).getAttribute('aria-expanded')).toBe('false')
  const menu = screen.getByRole('button', { name: 'menu' })
  expect(menu.getAttribute('aria-expanded')).toBe('true')
  expect(menu.hasAttribute('data-open')).toBe(true)
  expect(screen.getByRole('button', { name: 'plain' }).hasAttribute('aria-expanded')).toBe(false)
})

it('gives its hint to the app’s tooltip, never the browser’s title', () => {
  render(<WebButton title="Next month">next</WebButton>)
  const button = screen.getByRole('button', { name: 'next' })
  expect(button.getAttribute('data-tip')).toBe('Next month')
  expect(button.hasAttribute('title')).toBe(false)
})
