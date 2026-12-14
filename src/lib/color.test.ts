// The subtitle colour helper: a stored colour and an opacity become one CSS colour; a broken colour reads as white.
import { describe, expect, it } from 'vitest'
import { rgba } from './color'

describe('rgba', () => {
  it('combines a stored colour with its opacity, kept between 0 and 100 %', () => {
    expect(rgba('#FF0000', 100)).toBe('rgba(255, 0, 0, 1)')
    expect(rgba('#000000', 50)).toBe('rgba(0, 0, 0, 0.5)')
    expect(rgba('#00ff00', 150)).toBe('rgba(0, 255, 0, 1)')
    expect(rgba('not a colour', 0)).toBe('rgba(255, 255, 255, 0)')
  })
})
