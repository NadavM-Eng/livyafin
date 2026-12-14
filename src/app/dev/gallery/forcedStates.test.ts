// The gallery's forced states: hover, focus and pressed rules get a copy that matches inside a cell marked with that state, and nothing else changes.
import { expect, it } from 'vitest'
import { forcedSelector } from './forcedStates'

it('replaces each forced pseudo-class by its cell, and leaves rules without one alone', () => {
  expect(forcedSelector('.b:hover')).toBe('.b:is([data-force="hover"] *)')
  expect(forcedSelector('.row:hover .more, .b:active')).toBe('.row:is([data-force="hover"] *) .more, .b:is([data-force="pressed"] *)')
  expect(forcedSelector('.f:focus-within')).toBe('.f:is([data-force="focus"] *)')
  // focus goes to the control only; focus-visible is not read as focus followed by "-visible"
  expect(forcedSelector('.b:focus-visible')).toBe('.b:is([data-force="focus"] :is(a[href], button, input, select, textarea, [tabindex]))')
  expect(forcedSelector('.b:focus')).toBe(forcedSelector('.b:focus-visible'))
  expect(forcedSelector('.b[aria-checked="true"]')).toBeNull()
  expect(forcedSelector('.b::-moz-focus-inner')).toBeNull()
})
