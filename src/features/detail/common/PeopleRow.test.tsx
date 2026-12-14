// The people row asks for the people's favourite flags only when a person's menu first opens, and the menu waits for the answer.
// @vitest-environment jsdom
import type { BaseItemPerson } from '@jellyfin/sdk/lib/generated-client/models'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PeopleRow } from './PeopleRow'

let answer: { data: Record<string, boolean> | undefined; isPending: boolean } = { data: undefined, isPending: true }
const favoritesQuery = vi.fn((_itemId: string, _people: readonly BaseItemPerson[], enabled: boolean) => (enabled ? answer : { data: undefined, isPending: true }))
vi.mock('./detailQueries', () => ({ usePeopleFavorites: (a: string, b: readonly BaseItemPerson[], c: boolean) => favoritesQuery(a, b, c) }))
vi.mock('../../common/cardAdapters', () => ({ useCardContext: () => ({ baseUrl: '' }) }))
vi.mock('../../common/links', () => ({ useLinkClick: () => () => undefined }))
vi.mock('../../common/useItemActions', () => ({ useItemActions: () => ({ setFavorite: vi.fn() }) }))
vi.mock('../../common/useTranslate', () => ({ useTranslate: () => ({ t: (k: string) => k, locale: 'en' }) }))
vi.mock('../../../app/nav', () => ({ itemDestination: () => '/item/p', useNav: () => ({ item: vi.fn() }) }))
vi.mock('../../../ui', async (orig) => ({
  ...(await orig<typeof import('../../../ui')>()),
  ItemRow: ({ count, renderItem }: { count: number; renderItem: (i: number) => ReactNode }) => <>{Array.from({ length: count }, (_, i) => renderItem(i))}</>,
  PersonCard: ({ name, onContextMenu }: { name?: string | null; onContextMenu?: (e: React.MouseEvent<HTMLElement>) => void }) => (
    <button type="button" onContextMenu={onContextMenu}>
      {name}
    </button>
  ),
  ContextMenu: ({ items }: { items: { key: string; headline: string }[] }) => (
    <div role="menu">
      {items.map((i) => (
        <span key={i.key}>{i.headline}</span>
      ))}
    </div>
  ),
}))

afterEach(cleanup)
const people: BaseItemPerson[] = [{ Id: 'p1', Name: 'Ada' }]

describe('PeopleRow favourites on demand', () => {
  it('asks only when a menu opens, shows the menu once the flags are known, then keeps asking', () => {
    answer = { data: undefined, isPending: true }
    const { rerender } = render(<PeopleRow people={people} itemId="m1" restoreKey="r" />)
    expect(favoritesQuery.mock.calls.every((c) => c[2] === false)).toBe(true)

    fireEvent.contextMenu(screen.getByText('Ada'))
    expect(favoritesQuery.mock.lastCall?.[2]).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()

    answer = { data: { p1: true }, isPending: false }
    rerender(<PeopleRow people={people} itemId="m1" restoreKey="r" />)
    expect(screen.getByRole('menu').textContent).toContain('remove_favorite')
  })

  it('a row without a menu never asks', () => {
    favoritesQuery.mockClear()
    render(<PeopleRow people={people} withMenu={false} restoreKey="r" />)
    fireEvent.contextMenu(screen.getByText('Ada'))
    expect(favoritesQuery.mock.calls.every((c) => c[2] === false)).toBe(true)
  })
})
