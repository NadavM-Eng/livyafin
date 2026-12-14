// The one menu's keys and its row kinds: it starts on its starting row, arrows wrap, Home/End jump, typing finds a row (again and again steps on), Escape closes; a greyed row runs nothing.
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { menuRows } from '../overlays/dialogItems'
import { SelectedDot } from '../overlays/SelectedDot'
import { Switch } from '../inputs/Switch'
import { Menu } from './Menu'

afterEach(cleanup)
const settle = () => act(() => new Promise((r) => setTimeout(r, 50)))
const focused = () => document.activeElement?.textContent

it('moves with the keys, finds rows by typing, and closes on Escape', async () => {
  const onClose = vi.fn()
  const off = vi.fn()
  const button = document.createElement('button')
  document.body.append(button)
  render(
    <Menu
      at={button}
      label="Sort"
      onClose={onClose}
      items={[
        { id: 'n', label: 'Name', run: () => {} },
        { id: 'd', label: 'Date added', initial: true, run: () => {} },
        { id: 'p', label: 'Date played', run: () => {} },
        { id: 'r', label: 'Rating', disabled: true, run: off },
      ]}
    />,
  )
  await settle()
  // the pop-up itself is the menu, named
  expect(screen.getByRole('menu', { name: 'Sort' }).contains(document.activeElement)).toBe(true)
  expect(focused()).toBe('Date added')
  fireEvent.keyDown(document.activeElement!, { key: 'End' })
  expect(focused()).toBe('Rating')
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
  expect(focused()).toBe('Name')
  fireEvent.keyDown(document.activeElement!, { key: 'd' })
  expect(focused()).toBe('Date added')
  fireEvent.keyDown(document.activeElement!, { key: 'd' })
  expect(focused()).toBe('Date played')
  fireEvent.click(screen.getByText('Rating'))
  expect(off).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  expect(onClose).toHaveBeenCalledTimes(1)
  button.remove()
})

it('finds a Hebrew row by its first letter', async () => {
  render(
    <Menu
      at={{ x: 10, y: 10 }}
      label="מיון"
      onClose={() => {}}
      items={[
        { id: 'n', label: 'שם', run: () => {} },
        { id: 'r', label: 'אקראי', run: () => {} },
      ]}
    />,
  )
  await settle()
  // jsdom lays nothing out, so nothing has taken focus: the key comes from the first row
  fireEvent.keyDown(screen.getAllByRole('menuitem')[0], { key: 'א' })
  expect(focused()).toBe('אקראי')
})

it('reads every option of a chooser as a choice: a radio for one of a set, a checkbox for one of several', async () => {
  const noop = () => {}
  render(
    <Menu
      at={{ x: 10, y: 10 }}
      label="Choices"
      onClose={noop}
      items={[
        // a chooser's rows as the TV list gives them: a selected dot (one of a set), a switch (one of several), an action
        ...menuRows([
          { key: 'name', headline: 'Name', leading: <SelectedDot selected />, onSelect: noop },
          { key: 'date', headline: 'Date', leading: <SelectedDot selected={false} />, onSelect: noop },
          { key: 'en', headline: 'English', trailing: <Switch checked presentational />, onSelect: noop },
          { key: 'he', headline: 'Hebrew', trailing: <Switch checked={false} presentational />, onSelect: noop },
          { key: 'play', headline: 'Play', onSelect: noop },
        ]),
        // a filter's values that can be on together
        { id: 'drama', label: 'Drama', checked: false, toggle: true, run: noop },
      ]}
    />,
  )
  await settle()
  const read = (role: string) => screen.queryAllByRole(role).map((r) => [r.textContent, r.getAttribute('aria-checked')])
  expect(read('menuitemradio')).toEqual([
    ['Name', 'true'],
    ['Date', 'false'],
  ])
  expect(read('menuitemcheckbox')).toEqual([
    ['English', 'true'],
    ['Hebrew', 'false'],
    ['Drama', 'false'],
  ])
  expect(read('menuitem')).toEqual([['Play', null]])
})
