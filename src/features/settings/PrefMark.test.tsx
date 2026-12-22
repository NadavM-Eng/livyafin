// The Settings row mark: its tip text (with the date) for the app's TipLayer, shown while its row has keyboard focus, and a press on it does not open the row.
// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { initI18n } from '../../i18n'
import { PrefMark } from './PrefMark'

beforeAll(async () => {
  await initI18n('en')
})
afterEach(() => cleanup())

it('carries its tip for the row and keeps a press from opening the row', () => {
  let opened = 0
  const { container } = render(
    <button type="button" onClick={() => opened++}>
      Title <PrefMark kind="admin" at={Date.UTC(2026, 11, 9, 12)} />
    </button>,
  )
  const mark = container.querySelector<HTMLElement>('[data-pref-mark="admin"]')!
  expect(mark.dataset.tip).toMatch(/Set by the administrator on Dec 9/)
  // the row's keyboard focus shows it (TipLayer looks for data-tip-row inside the focused row); a tap pins it
  expect(mark.hasAttribute('data-tip-row')).toBe(true)
  expect(mark.hasAttribute('data-tip-tap')).toBe(true)
  fireEvent.click(mark)
  expect(opened).toBe(0)
})
