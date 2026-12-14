// The chip group's single choice: a radio group whose chosen chip is checked, and a disabled chip that stays focusable but chooses nothing.
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ChipGroup } from './ChipGroup'

afterEach(cleanup)

it('is a radio group, and a disabled option chooses nothing', () => {
  const onChange = vi.fn()
  render(
    <ChipGroup
      label="Match"
      options={[
        { value: 'any', label: 'Any' },
        { value: 'all', label: 'All', disabled: true },
      ]}
      value="any"
      onChange={onChange}
    />,
  )
  expect(screen.getByRole('radiogroup', { name: 'Match' })).toBeTruthy()
  const [any, all] = screen.getAllByRole('radio')
  expect(any.getAttribute('aria-checked')).toBe('true')
  expect(all.getAttribute('aria-checked')).toBe('false')
  expect(all.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(all)
  expect(onChange).not.toHaveBeenCalled()
  fireEvent.click(any)
  expect(onChange).toHaveBeenCalledWith('any')
})
