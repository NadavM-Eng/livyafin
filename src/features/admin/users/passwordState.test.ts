// What the user page may say about a password on Jellyfin 10.11 (reported) and 12 (HasPassword is always true there).
import { describe, expect, it } from 'vitest'
import { passwordReported, passwordState } from './passwordState'

describe('passwordReported', () => {
  it('is true before 12, false from 12, null when the version is unknown', () => {
    expect(passwordReported('10.11.11')).toBe(true)
    expect(passwordReported('12.0.0')).toBe(false)
    expect(passwordReported('12.4.0')).toBe(false)
    expect(passwordReported(undefined)).toBeNull()
    expect(passwordReported('nightly')).toBeNull()
  })
})

describe('passwordState', () => {
  it('says set or none only when the server reports it', () => {
    expect(passwordState(true, true)).toBe('set')
    expect(passwordState(false, true)).toBe('none')
    // Jellyfin 12 answers true for every account, also one made without a password
    expect(passwordState(true, false)).toBe('unknown')
    expect(passwordState(false, false)).toBe('unknown')
    expect(passwordState(true, null)).toBe('unknown')
    expect(passwordState(undefined, true)).toBe('unknown')
  })
})
