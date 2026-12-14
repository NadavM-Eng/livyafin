// The web text field's keys: Enter submits a one-line field, and Escape clears a search (and goes no further) before it closes anything; a read-only one keeps its text.
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { initI18n } from '../../i18n/index'
import { TextInput } from './TextInput'

beforeAll(async () => {
  await initI18n('en')
})
afterEach(cleanup)

it('submits on Enter, and Escape clears a search without reaching what is around it', () => {
  const onSubmit = vi.fn()
  const onChange = vi.fn()
  const outside = vi.fn()
  render(
    <div onKeyDown={outside}>
      <TextInput label="Code" value="1234" onChange={() => {}} onSubmit={onSubmit} />
      <TextInput label="Search" value="film" onChange={onChange} name="search" />
    </div>,
  )
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Code' }), { key: 'Enter' })
  expect(onSubmit).toHaveBeenCalledWith('1234')
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Search' }), { key: 'Escape' })
  expect(onChange).toHaveBeenCalledWith('')
  expect(outside).toHaveBeenCalledTimes(1)
})

it('keeps a read-only search on Escape, and turns iOS corrections off with spell-check', () => {
  const onChange = vi.fn()
  render(<TextInput label="Search" value="film" onChange={onChange} name="search" readOnly />)
  const box = screen.getByRole('textbox', { name: 'Search' })
  fireEvent.keyDown(box, { key: 'Escape' })
  expect(onChange).not.toHaveBeenCalled()
  expect(box.getAttribute('autocorrect')).toBe('off')
})
