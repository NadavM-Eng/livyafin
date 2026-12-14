// @vitest-environment jsdom
import { Jellyfin } from '@jellyfin/sdk'
import type { UserDto } from '@jellyfin/sdk/lib/generated-client/models'
import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Library } from '../../common/libraries'
import { GENRE_VIEW_OPTIONS, viewOptions } from '../../common/rowViewOptions'
import { fetchHomeRow, resolveCustomEndpointUrl, type RowFetchContext } from './rowFetchers'

vi.mock('../../common/suggestions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../common/suggestions')>()),
  getSuggestions: vi.fn(async () => []),
}))

const href = (base: string, ep: string) => resolveCustomEndpointUrl(base, ep)?.toString() ?? null

describe('resolveCustomEndpointUrl', () => {
  it('resolves relative paths under the base path', () => {
    expect(href('http://localhost:8096', '/Items')).toBe('http://localhost:8096/Items')
    expect(href('http://localhost:8096/jf/', 'Items/Latest')).toBe('http://localhost:8096/jf/Items/Latest')
    expect(href('http://localhost:8096/jf', '/Items')).toBe('http://localhost:8096/jf/Items')
  })

  it('never resolves outside the server and its base path', () => {
    for (const ep of [
      'http://evil.example/Items',
      ' https://evil.example/Items',
      '//evil.example/Items',
      ' //evil.example/Items',
      '\t//evil.example/Items',
      '\\evil.example/Items',
      '/\\evil.example/Items',
      '../other/Items',
      '%2e%2e/other',
      'javascript:alert(1)',
    ]) {
      const url = href('http://localhost:8096/jf/', ep)
      expect(url === null || url.startsWith('http://localhost:8096/jf/'), `${ep} -> ${url}`).toBe(true)
    }
  })

  it('rejects absolute and protocol-relative forms', () => {
    for (const ep of ['http://evil.example/Items', ' https://evil.example/Items', '\\\\evil.example/Items', '/\\\\evil.example/Items']) {
      expect(href('http://localhost:8096', ep), ep).toBeNull()
    }
  })
})

/** One genre, one studio and, per genre, one item with a backdrop; every other list is empty. Records the paths asked. */
const ANSWERS: Record<string, unknown[]> = {
  '/Genres': [{ Id: 'g1', Type: 'Genre', Name: 'G' }],
  '/Studios': [{ Id: 'st1', Type: 'Studio', Name: 'S', ImageTags: { Thumb: 't' } }],
  '/Items?genreIds': [{ Id: 'm1', Type: 'Movie', BackdropImageTags: ['b'] }],
}

function fakeServer() {
  const paths: string[] = []
  const http = axios.create({
    adapter: async (config) => {
      const url = new URL(http.getUri(config))
      paths.push(url.pathname)
      const list = ANSWERS[url.searchParams.has('genreIds') ? `${url.pathname}?genreIds` : url.pathname] ?? []
      return { data: { Items: list, TotalRecordCount: list.length }, status: 200, statusText: 'OK', headers: {}, config }
    },
  })
  const api = new Jellyfin({ clientInfo: { name: 'test', version: '1' }, deviceInfo: { name: 'test', id: 'device' } }).createApi('http://jf.test', 'token', http)
  return { api, paths }
}

const movies: Library = { id: 'lib1', name: 'Movies', type: 'CollectionFolder', collectionType: 'movies', isRecordingFolder: false }
const context = (api: RowFetchContext['api']): RowFetchContext => ({
  api,
  serverId: 's',
  userId: 'u',
  user: {} as UserDto,
  libraries: [movies],
  limit: 10,
  enableRewatching: false,
  maxDaysNextUp: -1,
  isRefresh: false,
})

describe('fetchHomeRow', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('names a library row from the library list without asking the server for the library', async () => {
    const { api, paths } = fakeServer()
    const byParent = await fetchHomeRow({ type: 'ByParent', parentId: 'lib1', recursive: true, sort: null, viewOptions: viewOptions() }, context(api))
    const suggestions = await fetchHomeRow({ type: 'Suggestions', parentId: 'lib1', viewOptions: viewOptions() }, context(api))
    expect(byParent.title).toEqual({ text: 'Movies' })
    expect(suggestions.title).toEqual({ key: 'suggestions_for', p1: 'Movies' })
    expect(paths).toEqual(['/Items'])
  })

  it('still asks for a folder that is not a library', async () => {
    const { api, paths } = fakeServer()
    await fetchHomeRow({ type: 'ByParent', parentId: 'folder9', recursive: false, sort: null, viewOptions: viewOptions() }, context(api))
    expect(paths).toContain('/Items/folder9')
  })

  it.each([
    ['Genres', 'g1'],
    ['Studios', 'st1'],
  ] as const)('asks for %s pictures as wide as the Home tile or a quarter of the window, whichever is wider', async (type, id) => {
    const picture = async (width: number) => {
      vi.stubGlobal('innerWidth', width)
      const { api } = fakeServer()
      const row = await fetchHomeRow({ type, parentId: 'lib1', viewOptions: GENRE_VIEW_OPTIONS }, context(api))
      return new URL(row.imageOverrides?.[id] ?? '').searchParams.get('fillWidth')
    }
    // the 128 dp high tile is 228 dp wide (bucket 240); a quarter of 1920 is 480
    expect(await picture(600)).toBe('240')
    expect(await picture(1920)).toBe('480')
  })
})
