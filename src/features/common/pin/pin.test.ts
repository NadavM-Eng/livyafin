// The PIN key model: keys, the 4-key minimum, the arrow row on touch, and a profile's protection.
import { describe, expect, it } from 'vitest'
import { hasArrowKeys, isPinLongEnough, pinKeyFor, profileProtectionOf } from './pin'

describe('pin', () => {
  it('maps keys to PIN characters', () => {
    expect(pinKeyFor('ArrowUp')).toBe('U')
    expect(pinKeyFor('ArrowRight')).toBe('R')
    expect(pinKeyFor('ArrowDown')).toBe('D')
    expect(pinKeyFor('ArrowLeft')).toBe('L')
    expect(pinKeyFor('7')).toBe('7')
    expect(pinKeyFor('a')).toBeNull()
    expect(pinKeyFor('Enter')).toBeNull()
  })

  it('requires 4 keys', () => {
    expect(isPinLongEnough('12U')).toBe(false)
    expect(isPinLongEnough('12UL')).toBe(true)
  })

  it('keeps the arrow row on touch only for a PIN that holds arrows (flow test F10)', () => {
    expect(hasArrowKeys('1234')).toBe(false)
    expect(hasArrowKeys('12UL')).toBe(true)
    expect(hasArrowKeys(null)).toBe(false)
  })

  it('derives protection login > pin > none', () => {
    expect(profileProtectionOf({ pin: '1234', requireLogin: true })).toBe('LOGIN')
    expect(profileProtectionOf({ pin: '1234', requireLogin: false })).toBe('PIN')
    expect(profileProtectionOf({ pin: '  ', requireLogin: false })).toBe('NONE')
  })
})
