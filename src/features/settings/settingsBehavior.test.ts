import { afterEach, describe, expect, it } from 'vitest'
import { getPrefs, PREFERENCE_DEFAULTS, resetPrefs, setPref } from '../../stores/preferences'
import { screensaverShown, start, stop, useScreensaverStore } from '../common/screensaverService'
import { resetSubtitleStyle } from './subtitleStyle'
import { redact } from '../common/clientLog'

afterEach(() => resetPrefs('all'))

describe('resetSubtitleStyle', () => {
  it('SDR reset restores the style and turns the separate HDR style off (fresh SubtitlePreferences upstream)', () => {
    setPref('subFontColor', '#FFFF00')
    setPref('subSeparateHdr', true)
    setPref('hdrSubFontColor', '#00FFFF')
    resetSubtitleStyle(false)
    const p = getPrefs()
    expect(p.subFontColor).toBe(PREFERENCE_DEFAULTS.subFontColor)
    expect(p.subSeparateHdr).toBe(false)
    expect(p.hdrSubFontColor).toBe('#00FFFF')
  })

  it('HDR reset touches only the HDR copy', () => {
    setPref('subFontColor', '#FFFF00')
    setPref('subSeparateHdr', true)
    setPref('hdrSubFontColor', '#00FFFF')
    resetSubtitleStyle(true)
    const p = getPrefs()
    expect(p.hdrSubFontColor).toBe(PREFERENCE_DEFAULTS.subFontColor)
    expect(p.subFontColor).toBe('#FFFF00')
    expect(p.subSeparateHdr).toBe(true)
  })
})

describe('screensaver start', () => {
  it('the Settings row\'s start() shows the screensaver even while it is switched off', () => {
    expect(useScreensaverStore.getState().enabled).toBe(false)
    start()
    expect(screensaverShown(useScreensaverStore.getState())).toBe(true)
    stop(true)
    expect(screensaverShown(useScreensaverStore.getState())).toBe(false)
  })
})

describe('client log redaction', () => {
  it('hides the token in both query names a media URL may use', () => {
    const out = redact('GET http://s/Audio/1/universal?userId=u&ApiKey=secret1&x=1 and /Videos/2/stream?api_key=secret2')
    expect(out).not.toContain('secret1')
    expect(out).not.toContain('secret2')
    expect(out).toContain('ApiKey=[REDACTED]&x=1')
    expect(out).not.toContain('$2')
    expect(redact('Authorization: MediaBrowser Token="abc", Client="x"')).toBe('Authorization: MediaBrowser Token="[REDACTED]", Client="x"')
  })
})
