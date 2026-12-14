// The field only bots fill, in both request forms (security review 24, row 25): off screen, hidden from assistive technology, out of reach of Tab and the arrow keys; filled, it sends no proof of work.
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { SignupInfo } from '../../api/signup'
import { initI18n } from '../../i18n'
import f from '../../ui/inputs/formFields.module.css'
import { ResetAskForm } from './ResetAskForm'
import { SignUpForm } from './SignUpForm'

const submit = vi.fn(async (_body: object) => ({ ticket: 't1' }))
const requestReset = vi.fn(async (_body: object) => ({ ticket: 't2' }))
vi.mock('../../api/signup', async (orig) => ({
  ...(await orig<typeof import('../../api/signup')>()),
  signupApi: { submit: (b: object) => submit(b), requestReset: (b: object) => requestReset(b) },
}))
vi.mock('./botCheck', () => ({ useBotCheck: () => ({ open: () => undefined, send: <T,>(fn: (p: { altcha: string; elapsedMs: number }) => Promise<T>) => fn({ altcha: 'solved', elapsedMs: 4000 }) }) }))

beforeAll(async () => {
  await initI18n('en')
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
})

const info: SignupInfo = { open: true, resetOpen: true, askEmail: false, requireEmail: false, requireNote: true, languages: ['en'] }

const forms = [
  { kind: 'sign-up', form: <SignUpForm info={info} serverName="Test" onSent={vi.fn()} onClosed={vi.fn()} />, sent: submit },
  { kind: 'reset', form: <ResetAskForm info={info} initialName="Dana" serverName="Test" onSent={vi.fn()} onClosed={vi.fn()} />, sent: requestReset },
]

describe.each(forms)('$kind form', ({ form, sent }) => {
  it('hides the field for bots the same way, and a filled one sends an empty proof', async () => {
    const { container } = render(<MemoryRouter>{form}</MemoryRouter>)
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]')
    if (!trap) throw new Error('no field for bots')
    expect(trap.tabIndex).toBe(-1)
    expect(trap.getAttribute('autocomplete')).toBe('off')
    expect(trap.hasAttribute('data-focusable')).toBe(false)
    const wrap = trap.closest('[aria-hidden="true"]')
    expect(wrap?.className).toBe(f.honeypot)
    expect(trap.closest('[hidden], [style]')).toBeNull()

    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Dana' } })
    fireEvent.change(screen.getByRole('textbox', { name: /who/i }), { target: { value: 'Avi’s sister' } })
    fireEvent.change(trap, { target: { value: 'https://spam.test' } })
    fireEvent.click(screen.getByRole('button', { name: /send/i }))
    await waitFor(() => expect(sent).toHaveBeenCalledOnce())
    expect(sent.mock.calls[0][0]).toMatchObject({ altcha: '', website: 'https://spam.test', username: 'Dana' })
  })

  it('sends the proof when the field for bots stays empty', async () => {
    render(<MemoryRouter>{form}</MemoryRouter>)
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Dana' } })
    fireEvent.change(screen.getByRole('textbox', { name: /who/i }), { target: { value: 'Avi’s sister' } })
    fireEvent.click(screen.getByRole('button', { name: /send/i }))
    await waitFor(() => expect(sent).toHaveBeenCalledOnce())
    expect(sent.mock.calls[0][0]).toMatchObject({ altcha: 'solved', website: '' })
  })
})
