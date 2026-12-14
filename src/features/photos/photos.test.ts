// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { slideshowPath } from '../../api/library/librarySource'
import { loadDisplayInfo } from '../../lib/library/displayInfo'
import { mergeFilter } from '../../lib/library/filter'
import { VIEW_OPTIONS_WIDE } from '../../lib/library/viewOptions'
import { parseSlideshowParams, slideshowRequest, withViewerPosition } from './photoQuery'
import { migrateDisplayInfo } from './photoStorage'
import { screensaverRequest } from './screensaverItems'
import {
  applyPan,
  applyZoom,
  colorMatrix,
  DEFAULT_FILTER,
  dragBy,
  effectiveTranslation,
  IDENTITY,
  isZoomed,
  needsOriginal,
  screenImageEdge,
  slideshowDelay,
  zoomAt,
} from './slideshowModel'
import { SlideshowTimer } from './slideshowTimer'

const screen = { width: 1000, height: 500 }

describe('viewer address and request', () => {
  it('the slideshow request lists photos (and videos when enabled) with one sort key', () => {
    const base = { userId: 'u', parentId: 'p', recursive: true, sort: { sort: 'DateCreated', direction: 'Descending' } as const, filter: { favorite: true } }
    const photos = slideshowRequest({ ...base, playVideos: false })
    expect(photos.includeItemTypes).toEqual(['Photo'])
    expect(photos.sortBy).toEqual(['DateCreated'])
    expect(photos.isFavorite).toBe(true)
    expect(photos.fields).toContain('Width')
    expect(slideshowRequest({ ...base, playVideos: true }).includeItemTypes).toEqual(['Photo', 'Video'])
  })

  it('parses the slideshow route', () => {
    const p = parseSlideshowParams('album', new URLSearchParams('index=7&id=abc&start=1&recursive=1&sort=DateCreated&order=desc'))
    expect(p).toMatchObject({ parentId: 'album', index: 7, itemId: 'abc', start: true, recursive: true, sort: { sort: 'DateCreated', direction: 'Descending' } })
    const d = parseSlideshowParams('a', new URLSearchParams('index=-3&sort=Bogus&filter=not json'))
    expect(d).toMatchObject({ index: 0, itemId: null, start: false, recursive: false, sort: { sort: 'SortName', direction: 'Ascending' }, filter: {} })
  })

  it('a photo card opens the viewer with the grid order: its sort and the filters that are on', () => {
    const state = { sort: { sort: 'DateCreated', direction: 'Descending' } as const, filter: mergeFilter({}, { favorite: true }), viewOptions: VIEW_OPTIONS_WIDE }
    const href = slideshowPath('lib', state, { index: 2, id: 'abc', recursive: false })
    expect(href).toBe('/slideshow/lib?index=2&id=abc&sort=DateCreated&order=desc&filter=%7B%22favorite%22%3Atrue%7D')
    const q = new URL(href, 'http://x').searchParams
    expect(parseSlideshowParams('lib', q)).toMatchObject({ index: 2, itemId: 'abc', recursive: false, sort: state.sort, filter: { favorite: true } })
    expect(slideshowPath('lib', { ...state, sort: { sort: 'SortName', direction: 'Ascending' }, filter: {} }, { index: 0, recursive: true, start: true })).toBe(
      '/slideshow/lib?index=0&start=1&recursive=1&sort=SortName',
    )
  })

  it('puts the photo on screen into the viewer address and keeps the rest', () => {
    const q = new URLSearchParams('index=0&id=first&sort=DateCreated&start=1')
    const n = withViewerPosition(q, 14, 'last')!
    expect(n.toString()).toBe('index=14&id=last&sort=DateCreated&start=1')
    expect(parseSlideshowParams('a', n)).toMatchObject({ index: 14, itemId: 'last', start: true })
    expect(withViewerPosition(n, 14, 'last')).toBeNull()
    expect(withViewerPosition(new URLSearchParams(''), 0, 'x')?.toString()).toBe('index=0&id=x')
  })
})

describe('links and settings from before the photo pages used the library grid', () => {
  afterEach(() => localStorage.clear())

  it('an old viewer link keeps its filter, in the library grid spelling', () => {
    const old = new URLSearchParams({ index: '2', id: 'abc', sort: 'DateCreated', order: 'desc', filter: '{"favorite":true,"videoTypes":["4K","Blu-Ray","3D","HD"],"years":["x",2020]}' })
    const p = parseSlideshowParams('lib', old)
    expect(p.filter).toEqual({ favorite: true, videoTypes: ['FOUR_K', 'BLU_RAY', 'THREE_D', 'HD'], years: [2020] })
    expect(slideshowRequest({ userId: 'u', parentId: 'lib', recursive: false, sort: p.sort, filter: p.filter, playVideos: false })).toMatchObject({ isFavorite: true, is4K: true, is3D: true, isHd: true, videoTypes: ['BluRay'], years: [2020] })
    // a new link (the library grid's own spelling) reads the same
    expect(parseSlideshowParams('lib', new URLSearchParams({ filter: '{"videoTypes":["FOUR_K"],"override":"NONE","genres":null}' })).filter).toEqual({ videoTypes: ['FOUR_K'] })
  })

  it('old saved sort, filter and view options move to the library grid once', () => {
    const oldKey = 'wholphin.photos.display.v1.srv:usr'
    const viewOptions = { columns: 5, spacing: 8, contentScale: 'FIT', aspectRatio: 'SQUARE', showDetails: false, showBackdrop: true, imageType: 'PRIMARY', showTitles: false, type: 'GRID', artistSource: null }
    localStorage.setItem(oldKey, JSON.stringify({ lib1: { sort: 'DateCreated', direction: 'Descending', filter: { favorite: true, videoTypes: ['4K'] }, viewOptions }, lib2: { sort: 'Random', direction: 'Ascending' } }))
    migrateDisplayInfo('srv', 'usr', 'lib1')
    expect(loadDisplayInfo('srv', 'usr', 'lib1')).toEqual({ sort: { sort: 'DateCreated', direction: 'Descending' }, filter: { favorite: true, videoTypes: ['FOUR_K'] }, viewOptions })
    expect(Object.keys(JSON.parse(localStorage.getItem(oldKey)!))).toEqual(['lib2'])
    // the library grid's own entry wins from then on, and the last old entry takes the old key with it
    migrateDisplayInfo('srv', 'usr', 'lib1')
    expect(loadDisplayInfo('srv', 'usr', 'lib1')?.sort.sort).toBe('DateCreated')
    migrateDisplayInfo('srv', 'usr', 'lib2')
    expect(loadDisplayInfo('srv', 'usr', 'lib2')).toMatchObject({ sort: { sort: 'Random', direction: 'Ascending' }, filter: {}, viewOptions: null })
    expect(localStorage.getItem(oldKey)).toBeNull()
    migrateDisplayInfo('srv', 'usr', 'lib3')
    expect(loadDisplayInfo('srv', 'usr', 'lib3')).toBeNull()
  })
})

describe('zoom, pan, rotation', () => {
  it('zooms within 1..5 and resets the pan at <= 1.02', () => {
    let t = applyZoom(IDENTITY, 0.15)
    expect(t.zoom).toBeCloseTo(1.15)
    t = applyZoom({ ...t, zoom: 4.95 }, 0.15)
    expect(t.zoom).toBe(5)
    expect(applyZoom({ zoom: 1.05, panX: 30, panY: -30, rotation: 90 }, -0.05)).toEqual({ zoom: 1, panX: 0, panY: 0, rotation: 90 })
    expect(isZoomed(1.02)).toBe(false)
    expect(isZoomed(1.03)).toBe(true)
  })

  it('zooming out shrinks the pan proportionally', () => {
    const t = applyZoom({ zoom: 2, panX: 100, panY: -50, rotation: 0 }, -0.5)
    expect(t.zoom).toBe(1.5)
    expect(t.panX).toBeCloseTo(50)
    expect(t.panY).toBeCloseTo(-25)
  })

  it('clamps the pan to 75% of the screen', () => {
    const t = applyPan({ ...IDENTITY, zoom: 2 }, 5000, -5000, screen)
    expect(t.panX).toBe(750)
    expect(t.panY).toBe(-375)
  })

  it('photos translate by pan * (1 + zoom) / 2 (pan-dependent origin), videos by the pan', () => {
    const t = { zoom: 3, panX: 10, panY: 20, rotation: 0 }
    expect(effectiveTranslation(t, false)).toEqual({ x: 20, y: 40 })
    expect(effectiveTranslation(t, true)).toEqual({ x: 10, y: 20 })
  })

  it('wheel / pinch zoom keeps the point under the pointer', () => {
    const t = zoomAt(IDENTITY, 2, 100, 50, screen, false)
    const tr = effectiveTranslation(t, false)
    // the local point under the pointer (100, 50) stays at (100, 50)
    expect(2 * 100 + tr.x).toBeCloseTo(100)
    expect(2 * 50 + tr.y).toBeCloseTo(50)
    expect(zoomAt(t, 1, 0, 0, screen, false)).toMatchObject({ zoom: 1, panX: 0, panY: 0 })
  })

  it('drag moves the image by the pointer delta', () => {
    const t = dragBy({ zoom: 2, panX: 0, panY: 0, rotation: 0 }, 30, -15, screen, false)
    expect(effectiveTranslation(t, false).x).toBeCloseTo(30)
    expect(effectiveTranslation(t, false).y).toBeCloseTo(-15)
  })
})

describe('image size', () => {
  it('requests the screen size in device pixels, rounded up', () => {
    expect(screenImageEdge({ width: 1920, height: 1080 }, 1)).toBe(2048)
    expect(screenImageEdge({ width: 390, height: 844 }, 3)).toBe(2560)
  })

  it('fetches the original only when zoomed past the resized copy', () => {
    const base = { edge: 2048, imageWidth: 6000, imageHeight: 4000, screen: { width: 1920, height: 1080 }, dpr: 1, rotated: false }
    expect(needsOriginal({ ...base, zoom: 1 })).toBe(false)
    expect(needsOriginal({ ...base, zoom: 1.1 })).toBe(false)
    expect(needsOriginal({ ...base, zoom: 2 })).toBe(true)
    expect(needsOriginal({ ...base, zoom: 3, imageWidth: 1800, imageHeight: 1200 })).toBe(false)
  })
})

describe('colour filter', () => {
  it('has no matrix at the defaults', () => {
    expect(colorMatrix(DEFAULT_FILTER)).toBeNull()
  })

  it('keeps saturation together with RGB (fixes the upstream overwrite)', () => {
    const m = colorMatrix({ ...DEFAULT_FILTER, saturation: 0, red: 200 })!
    // greyscale rows, red row doubled
    expect(m[0]).toBeCloseTo(0.426)
    expect(m[1]).toBeCloseTo(1.43)
    expect(m[5]).toBeCloseTo(0.213)
    expect(m[18]).toBe(1)
  })

  it('brightness and contrast scale RGB', () => {
    const m = colorMatrix({ ...DEFAULT_FILTER, brightness: 50, contrast: 200 })!
    expect(m[0]).toBeCloseTo(1)
    expect(m[6]).toBeCloseTo(1)
    expect(m[4]).toBe(0)
  })
})

describe('slideshow timer', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('ticks only while enabled and not paused, re-arming itself', () => {
    const ticks: number[] = []
    const timer = new SlideshowTimer(1000, () => ticks.push(Date.now()), () => {})
    timer.pulse()
    vi.advanceTimersByTime(3000)
    expect(ticks).toHaveLength(0)
    timer.start(false)
    vi.advanceTimersByTime(3000)
    expect(ticks).toHaveLength(3)
    timer.pause()
    vi.advanceTimersByTime(3000)
    expect(ticks).toHaveLength(3)
    timer.unpause()
    vi.advanceTimersByTime(3000)
    // unpause alone does not re-arm; the next pulse does
    expect(ticks).toHaveLength(3)
    timer.pulse()
    vi.advanceTimersByTime(1000)
    expect(ticks).toHaveLength(4)
    timer.dispose()
  })

  it('park holds until the next pulse; a video start arms nothing', () => {
    let ticks = 0
    const timer = new SlideshowTimer(500, () => ticks++, () => {})
    timer.start(true)
    vi.advanceTimersByTime(2000)
    expect(ticks).toBe(0)
    timer.pulse()
    vi.advanceTimersByTime(500)
    expect(ticks).toBe(1)
    timer.park()
    vi.advanceTimersByTime(5000)
    expect(ticks).toBe(1)
    timer.stop()
    timer.pulse()
    vi.advanceTimersByTime(5000)
    expect(ticks).toBe(1)
  })

  it('falls back to the default duration below the minimum', () => {
    expect(slideshowDelay(500)).toBe(5000)
    expect(slideshowDelay(2500)).toBe(2500)
  })
})

describe('screensaver', () => {
  it('sends the parental-rating cap and backdrop-only unless photos are included', () => {
    const r = screensaverRequest({ userId: 'u', itemTypes: ['Movie', 'Series'], maxAge: 16 })
    expect(r).toMatchObject({ recursive: true, sortBy: ['Random'], imageTypes: ['Backdrop'], maxOfficialRating: '16', hasParentalRating: true })
    const all = screensaverRequest({ userId: 'u', itemTypes: ['Photo'], maxAge: -1 })
    expect(all.imageTypes).toBeUndefined()
    expect(all.maxOfficialRating).toBeUndefined()
    expect(all.hasParentalRating).toBeUndefined()
  })
})
