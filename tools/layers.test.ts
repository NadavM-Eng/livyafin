// The layer rule as a test: src/api, lib, ui and stores import no feature, and a feature reaches another only through features/common or src/app; today's exceptions are listed, each with its reason.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src')
const LOWER = new Set(['api', 'lib', 'ui', 'stores'])

/** Today's feature-to-feature imports ("importer -> imported", under src, as written), each with why it stays for now. */
const ALLOWED: Record<string, string> = {
  'features/browse/CollectionFolderPage.tsx -> features/livetv/useLiveTvRoute': 'a library page hands a Live TV library to that feature’s own page',
  'features/browse/CollectionFolderPage.tsx -> features/music/useMusicRoute': 'a library page hands a music library to that feature’s own page',
  'features/browse/CollectionFolderPage.tsx -> features/photos/usePhotoRoute': 'a library page hands a photo library to that feature’s own page',
  'features/browse/FilteredCollectionPage.tsx -> features/music/service/musicService': 'playing a music genre starts the music service (loaded on demand)',
  'features/detail/MediaItemPage.tsx -> features/music/useMusicRoute': 'a music item opens on the music feature’s own page',
  'features/detail/MediaItemPage.tsx -> features/photos/usePhotoRoute': 'a photo item opens on the photos feature’s own page',
  'features/detail/movie/MovieDetails.tsx -> features/discover/DetailDiscover': 'the TV app’s Seerr "Discover" row on a film’s page (spec 04 §D.4)',
  'features/detail/person/PersonPage.tsx -> features/discover/DetailDiscover': 'the TV app’s Seerr "Discover" row on a person’s page (spec 04 §D.4)',
  'features/detail/series/SeriesDetailButtons.tsx -> features/discover/DetailDiscover': 'the Seerr request button among a series’ buttons (spec 04 §D.4)',
  'features/detail/series/SeriesDetails.tsx -> features/discover/DetailDiscover': 'the TV app’s Seerr "Discover" row on a series’ page (spec 04 §D.4)',
  'features/detail/playlist/PlaylistDetails.tsx -> features/music/components/MusicQueueMarker': 'a playlist of songs marks the one the music queue is playing',
  'features/detail/playlist/PlaylistDetails.tsx -> features/music/menu/useMusicContextMenu': 'a playlist of songs gets the music feature’s item menu',
  'features/discover/searchProvider.ts -> features/search/searchExtensions': 'Seerr registers itself at the search page’s extension point',
  'features/playback/ui/SubtitleStyleSheet.tsx -> features/settings/PreferenceList': 'the player’s subtitle sheet shows the settings page’s own rows',
  'features/playback/ui/SubtitleStyleSheet.tsx -> features/settings/useVisibilityContext': 'the player’s subtitle sheet hides the same rows the settings page hides',
  'features/search/SearchPage.tsx -> features/requests/RequestFromSearch': 'a search with no library result offers to request the title',
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(p)
    return /\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$|\.d\.ts$/.test(e.name) ? [p] : []
  })
}

const underSrc = (p: string) => relative(SRC, p).replaceAll('\\', '/')
const area = (p: string) => (p.startsWith('features/') ? p.split('/').slice(0, 2).join('/') : p.split('/')[0])

/** Every import (static, dynamic, re-export or bare) that breaks the rule, as "importer -> imported". */
function layerBreaks(): string[] {
  const out: string[] = []
  for (const file of sourceFiles(SRC)) {
    const from = area(underSrc(file))
    // an import written as an example in a comment is not one
    const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
    for (const m of text.matchAll(/(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)|import\s+['"](\.[^'"]+)['"]/g)) {
      const target = underSrc(resolve(dirname(file), m[1] ?? m[2] ?? m[3]))
      const to = area(target)
      if (from === to || !to.startsWith('features/')) continue
      if (LOWER.has(from) || (from.startsWith('features/') && to !== 'features/common')) out.push(`${underSrc(file)} -> ${target}`)
    }
  }
  return [...new Set(out)].sort()
}

it('keeps lower layers free of features, and features apart but for the listed exceptions', () => {
  const found = layerBreaks()
  // a new break: import it through features/common, or move the shared piece below the features (CLAUDE.md)
  expect(found.filter((b) => !(b in ALLOWED))).toEqual([])
  // a break that was fixed leaves the list
  expect(Object.keys(ALLOWED).filter((b) => !found.includes(b))).toEqual([])
})
