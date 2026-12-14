// Unit tests for the folder picker's path helpers.
import { describe, expect, it } from 'vitest'
import { fileChoices, folderChoices, parentOf } from './folderPath'

describe('parentOf', () => {
  it('walks up POSIX paths', () => {
    expect(parentOf('/media/movies')).toBe('/media')
    expect(parentOf('/media/movies/')).toBe('/media')
    expect(parentOf('/media')).toBe('/')
    expect(parentOf('/')).toBeNull()
  })
  it('walks up Windows paths', () => {
    expect(parentOf('Z:\\Media\\Movies')).toBe('Z:\\Media')
    expect(parentOf('Z:\\Media')).toBe('Z:\\')
    expect(parentOf('Z:\\')).toBeNull()
  })
  it('has no parent for empty input', () => {
    expect(parentOf('')).toBeNull()
  })
})

describe('folderChoices', () => {
  it('keeps folders and sorts them', () => {
    const out = folderChoices([
      { Name: 'b', Path: '/b', Type: 'Directory' },
      { Name: 'f.txt', Path: '/f.txt', Type: 'File' },
      { Name: 'A', Path: '/A', Type: 'Directory' },
    ])
    expect(out.map((e) => e.path)).toEqual(['/A', '/b'])
  })
})

describe('fileChoices', () => {
  it('lists folders before files in file mode', () => {
    const list = fileChoices([
      { Name: 'b.m3u', Path: '/tv/b.m3u', Type: 'File' },
      { Name: 'Zed', Path: '/tv/Zed', Type: 'Directory' },
      { Name: 'a.m3u', Path: '/tv/a.m3u', Type: 'File' },
      { Name: 'no path', Type: 'File' },
    ])
    expect(list.map((e) => [e.name, e.folder])).toEqual([
      ['Zed', true],
      ['a.m3u', false],
      ['b.m3u', false],
    ])
  })
})
