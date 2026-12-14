// The one confirm: a plain one starts on its own action (Enter confirms), a danger one on its own Cancel; a typed name holds the action (button and Enter) until it matches.
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { initI18n } from '../../i18n/index'
import { Confirm } from './Confirm'

beforeAll(async () => {
  await initI18n('en')
})
afterEach(cleanup)

const base = { open: true, title: 'Shut down?', cancelLabel: 'Cancel', confirmLabel: 'Shut down', onCancel: () => {} }
const settle = () => act(() => new Promise((r) => setTimeout(r, 50)))

it('starts a plain confirm on its action and a danger one on Cancel', async () => {
  render(<Confirm {...base} onConfirm={() => {}} />)
  await settle()
  expect(document.activeElement?.textContent).toBe('Shut down')
  cleanup()
  render(<Confirm {...base} tone="danger" onConfirm={() => {}} />)
  await settle()
  expect(document.activeElement?.textContent).toBe('Cancel')
})

it('starts on its own button when another confirm is already on the page', async () => {
  render(
    <>
      <div hidden>
        <button data-admin-confirm-ok>Elsewhere</button>
        <button data-admin-confirm-cancel>Elsewhere</button>
      </div>
      <Confirm {...base} onConfirm={() => {}} />
    </>,
  )
  await settle()
  expect(document.activeElement?.textContent).toBe('Shut down')
})

it('holds the action until the name is typed', () => {
  const onConfirm = vi.fn()
  render(<Confirm {...base} tone="danger" typedConfirm={{ phrase: 'Home Media', label: 'Type the name' }} onConfirm={onConfirm} />)
  const field = screen.getByRole('textbox')
  fireEvent.click(screen.getByText('Shut down'))
  // Enter in the field (the form's submit) waits for the name too
  fireEvent.submit(field.closest('form')!)
  expect(onConfirm).not.toHaveBeenCalled()
  fireEvent.change(field, { target: { value: 'home media' } })
  fireEvent.submit(field.closest('form')!)
  expect(onConfirm).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Shut down'))
  expect(onConfirm).toHaveBeenCalledTimes(2)
})
