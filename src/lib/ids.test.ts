import { describe, expect, it } from 'vitest'
import { normalizeId, randomId, sameId } from './ids'

describe('ids', () => {
  it('compares ids without dashes and case', () => {
    expect(normalizeId('ABCD-ef01')).toBe('abcdef01')
    expect(normalizeId(null)).toBeNull()
    expect(sameId('ABCD-EF01', 'abcdef01')).toBe(true)
    expect(sameId('a', null)).toBe(false)
  })

  it('makes 32 hex characters that differ each time', () => {
    expect(randomId()).toMatch(/^[0-9a-f]{32}$/)
    expect(randomId()).not.toBe(randomId())
  })
})
