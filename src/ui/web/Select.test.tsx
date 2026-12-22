// Select after a finger: the TV's centred list, which gives focus back to the drop-down when it closes.
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('../lib/inputModality', async (orig) => ({ ...(await orig<typeof import('../lib/inputModality')>()), lastInputWasTouch: () => true }))
const { Select } = await import('./Select')

afterEach(cleanup)

it('after a touch opens the centred list, and closing it gives focus back to the drop-down', async () => {
  const onChange = vi.fn()
  render(<Select label="Mode" value="a" onChange={onChange} options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]} />)
  const trigger = screen.getByRole('combobox', { name: 'Mode' })
  trigger.focus()
  fireEvent.click(trigger)
  const dialog = await screen.findByRole('dialog')
  expect(screen.queryByRole('listbox')).toBeNull()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(onChange).not.toHaveBeenCalled()
})
