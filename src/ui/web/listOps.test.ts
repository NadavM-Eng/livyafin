// Unit tests for the form kit's list helper.
import { describe, expect, it } from 'vitest'
import { toggleValue } from './listOps'

describe('toggleValue', () => {
  it('adds and removes', () => {
    expect(toggleValue(['a'], 'b', true)).toEqual(['a', 'b'])
    expect(toggleValue(['a', 'b'], 'a', false)).toEqual(['b'])
    expect(toggleValue(['a'], 'a', true)).toEqual(['a'])
  })
})
