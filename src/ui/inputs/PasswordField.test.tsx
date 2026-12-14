// The password box of every sign-in and password form: the warning sign on its error, the phone's Go key when Enter submits, typing goes on after show/hide, and an outside notice can describe it.
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../../i18n'
import { PasswordField } from './PasswordField'

beforeAll(async () => {
  await initI18n('en')
})
afterEach(cleanup)

describe('PasswordField', () => {
  it('says Go on the phone key only when Enter submits', () => {
    const onEnter = vi.fn()
    render(
      <>
        <PasswordField label="First" value="" onChange={() => {}} />
        <PasswordField label="Last" value="" onChange={() => {}} onEnter={onEnter} />
      </>,
    )
    expect(screen.getByLabelText('First').getAttribute('enterkeyhint')).toBeNull()
    const last = screen.getByLabelText('Last')
    expect(last.getAttribute('enterkeyhint')).toBe('go')
    fireEvent.keyDown(last, { key: 'Enter' })
    expect(onEnter).toHaveBeenCalledOnce()
  })

  it('shows the error with the warning sign, and is described by it and by an outside notice', () => {
    render(<PasswordField label="Password" value="x" onChange={() => {}} error="Wrong password" describedBy="locked-note" />)
    const box = screen.getByLabelText('Password')
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Wrong password')
    expect(alert.querySelector('svg')).not.toBeNull()
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(box.getAttribute('aria-describedby')).toBe(`${alert.id} locked-note`)
  })

  it('shows the password and puts the cursor back in the box', () => {
    render(<PasswordField label="Password" value="secret" onChange={() => {}} />)
    const box = screen.getByLabelText('Password')
    expect(box.getAttribute('type')).toBe('password')
    fireEvent.click(screen.getByRole('button', { pressed: false }))
    expect(box.getAttribute('type')).toBe('text')
    expect(document.activeElement).toBe(box)
  })
})
