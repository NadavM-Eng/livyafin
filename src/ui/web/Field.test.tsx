// The one wiring every form's control gets from Field (given an id): its id, the error state, and the note (the error, else the hint) that describes it.
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Field } from './Field'

afterEach(cleanup)

describe('Field with an id', () => {
  it('describes the control by its error, else its hint, and by nothing when it has neither', () => {
    render(
      <>
        <Field id="a" label="Error" error="Too short" help="A hint">
          {(w) => <input {...w} />}
        </Field>
        <Field id="b" label="Hint" error={null} help="Others will see it">
          {(w) => <input {...w} />}
        </Field>
        <Field id="c" label="Plain" error={null}>
          {(w) => <input {...w} />}
        </Field>
      </>,
    )
    const [a, b, c] = ['Error', 'Hint', 'Plain'].map((l) => screen.getByLabelText(l))
    expect([a.getAttribute('aria-invalid'), a.getAttribute('aria-describedby'), document.getElementById('a-note')?.textContent]).toEqual(['true', 'a-note', 'Too short'])
    expect([b.getAttribute('aria-invalid'), b.getAttribute('aria-describedby'), document.getElementById('b-note')?.textContent]).toEqual([null, 'b-note', 'Others will see it'])
    expect([c.getAttribute('aria-invalid'), c.getAttribute('aria-describedby')]).toEqual([null, null])
    expect([a, b, c].every((el) => el.hasAttribute('data-focusable'))).toBe(true)
  })
})
