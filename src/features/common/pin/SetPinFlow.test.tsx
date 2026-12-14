// The one set-PIN flow of the sign-in page and Settings: setting, removing and (Settings) changing a PIN by keyboard.
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../../../i18n'
import { SetPinFlow } from './SetPinFlow'

beforeAll(async () => {
  await initI18n('en')
})
afterEach(cleanup)

const heading = () => screen.getByTestId('pin-create').querySelector('h2')?.textContent
/** Arrow keys and digits, as a keyboard or a TV remote sends them. */
const type = (keys: readonly string[]) => {
  for (const key of keys) fireEvent.keyDown(screen.getByTestId('pin-create'), { key })
}
const enter = () =>
  act(() => {
    fireEvent.keyDown(screen.getByTestId('pin-create'), { key: 'Enter' })
  })

describe('SetPinFlow', () => {
  it('without a PIN: enter, confirm, and the PIN is set; arrows count as keys', async () => {
    const onAddPin = vi.fn()
    render(<SetPinFlow currentPin={null} onAddPin={onAddPin} onRemovePin={vi.fn()} onDismiss={vi.fn()} />)
    expect(heading()).toBe('Enter PIN')
    type(['1', 'ArrowUp', '2', 'ArrowLeft'])
    await enter()
    expect(heading()).toBe('Confirm PIN')
    type(['1', 'ArrowUp', '2', 'ArrowLeft'])
    await enter()
    expect(onAddPin).toHaveBeenCalledWith('1U2L')
  })

  it('with a PIN: typing it removes it', () => {
    const onRemovePin = vi.fn()
    render(<SetPinFlow currentPin="2580" onAddPin={vi.fn()} onRemovePin={onRemovePin} onDismiss={vi.fn()} />)
    type(['2', '5', '8'])
    expect(onRemovePin).not.toHaveBeenCalled()
    type(['0'])
    expect(onRemovePin).toHaveBeenCalledOnce()
  })

  it('change (Settings): the current PIN first, then the new one twice; the old one is never removed', async () => {
    const onAddPin = vi.fn()
    const onRemovePin = vi.fn()
    render(<SetPinFlow currentPin="2580" mode="change" onAddPin={onAddPin} onRemovePin={onRemovePin} onDismiss={vi.fn()} />)
    expect(heading()).toBe('Enter PIN')
    // a wrong sequence moves nothing on; Backspace corrects it
    type(['2', '5', '8', '1', 'Backspace'])
    expect(heading()).toBe('Enter PIN')
    await act(async () => type(['0']))
    expect(heading()).toBe('Enter new PIN')
    // too short: a toast, and the step stays
    type(['1', '2', '3'])
    await enter()
    expect(heading()).toBe('Enter new PIN')
    type(['4'])
    await enter()
    expect(heading()).toBe('Confirm PIN')
    type(['1', '2', '3', '4'])
    await enter()
    expect(onAddPin).toHaveBeenCalledWith('1234')
    expect(onRemovePin).not.toHaveBeenCalled()
  })
})
