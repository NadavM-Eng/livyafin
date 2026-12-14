import { describe, expect, it } from 'vitest'
import { languageName } from './language'

const t = (key: string) => (key === 'unknown' ? 'Unknown' : key)

describe('languageName', () => {
  it('names a language in the given locale, old three-letter codes included', () => {
    expect(languageName(t, 'eng', 'en')).toBe('English')
    expect(languageName(t, 'fre', 'en')).toBe('French')
    expect(languageName(t, 'ger', 'en')).toBe('German')
    expect(languageName(t, 'eng', 'he')).toBe('אנגלית')
  })

  it('"Unknown" without a code, the code in capitals when no name is known', () => {
    expect(languageName(t, null, 'en')).toBe('Unknown')
    expect(languageName(t, 'und', 'en')).toBe('Unknown')
    expect(languageName(t, 'qaa', 'en')).toBe('QAA')
    expect(languageName(t, 'not a tag', 'en')).toBe('NOT A TAG')
  })
})
