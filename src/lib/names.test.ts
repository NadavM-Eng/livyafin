// Account names compared as Jellyfin does (security review 24, row 27): NFC on both sides, trimmed, case-blind without the browser's locale.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nameTaken } from './names'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('nameTaken', () => {
  it('finds a name written another way: case, spaces, an accent composed or not', () => {
    expect(nameTaken(' dana ', ['Dana', 'Avi'])).toBe(true)
    expect(nameTaken('Dana K', ['Dana'])).toBe(false)
    const composed = 'Renée'
    const decomposed = 'Renée'
    expect(nameTaken(decomposed, [composed])).toBe(true)
    expect(nameTaken(composed, [decomposed])).toBe(true)
  })

  it('never calls an empty or blank name taken, and skips accounts without a name', () => {
    expect(nameTaken('', ['Dana'])).toBe(false)
    expect(nameTaken('   ', ['', null, undefined, '  '])).toBe(false)
    expect(nameTaken('Dana', [null, undefined])).toBe(false)
  })

  it('does not follow the browser language (Turkish upper case makes i a dotted İ)', () => {
    const upper = String.prototype.toLocaleUpperCase
    vi.spyOn(String.prototype, 'toLocaleUpperCase').mockImplementation(function (this: string) {
      return upper.call(this, 'tr')
    })
    expect(nameTaken('admin', ['ADMIN'])).toBe(true)
  })
})
