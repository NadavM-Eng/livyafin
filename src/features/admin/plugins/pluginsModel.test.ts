// Tests for plugin versions: four-part comparison, what runs on the server, update available, and the merged list.
import { describe, expect, it } from 'vitest'
import { compareVersions, isThirdParty, mergePlugins, newestCompatible, runsOn, versionsFor } from './pluginsModel'

const pkg = {
  name: 'Webhook',
  guid: '71552a5a-5c5c-4350-a2ae-ebe451a30173',
  category: 'Administration',
  owner: 'jellyfin',
  versions: [
    { version: '18.0.0.0', targetAbi: '10.11.0.0' },
    { version: '21.0.0.0', targetAbi: '10.11.8.0' },
    { version: '15.0.0.0', targetAbi: '10.9.7.0' },
    { version: '22.0.0.0', targetAbi: '12.4.0.0' },
  ],
}

describe('plugin versions', () => {
  it('compares four-part versions as numbers', () => {
    expect(compareVersions('10.11.11', '10.11.8.0')).toBeGreaterThan(0)
    expect(compareVersions('10.9.0.0', '10.11.0.0')).toBeLessThan(0)
    expect(compareVersions('14.0.0.0', '14.0')).toBe(0)
  })
  it('knows which versions run on the server and which is the newest that does', () => {
    expect(runsOn({ targetAbi: '10.11.8.0' }, '10.11.11')).toBe(true)
    expect(runsOn({ targetAbi: '12.4.0.0' }, '10.11.11')).toBe(false)
    expect(versionsFor(pkg, '10.11.11').map((v) => [v.version, v.compatible])).toEqual([
      ['22.0.0.0', false],
      ['21.0.0.0', true],
      ['18.0.0.0', true],
      ['15.0.0.0', true],
    ])
    expect(newestCompatible(pkg, '10.11.5')?.version).toBe('18.0.0.0')
  })
  it('merges installed and catalogue, with an update only when a newer compatible version exists', () => {
    const installed = [
      { Id: '71552a5a5c5c4350a2aeebe451a30173', Name: 'Webhook', Version: '18.0.0.0', CanUninstall: true, Status: 'Active' as const },
      { Id: 'b8715ed16c4745289ad3f72deb539cd4', Name: 'TMDb', Version: '10.11.11.0', CanUninstall: false, Status: 'Active' as const },
    ]
    const list = mergePlugins(installed, [pkg, { name: 'Fanart', guid: '170a157fac6c437aabddca9c25cebd39', versions: [] }], '10.11.11')
    expect(list.map((p) => p.name)).toEqual(['Fanart', 'TMDb', 'Webhook'])
    expect(list.find((p) => p.name === 'Webhook')?.update?.version).toBe('21.0.0.0')
    expect(list.find((p) => p.name === 'TMDb')).toMatchObject({ builtIn: true, category: 'MoviesAndShows', update: null })
    expect(list.find((p) => p.name === 'Fanart')?.installed).toBeNull()
    expect(mergePlugins([{ ...installed[0]!, Version: '21.0.0.0' }], [pkg], '10.11.11')[0]?.update).toBeNull()
  })
  it('shows one row per version number: the build Jellyfin 12 installs, which is the first it can run in the catalogue', () => {
    // one repository lists the 12 build first, another (unfiltered) the 10.11 build first; Jellyfin 12 lists both builds
    const twelveFirst = {
      name: 'Invented Tweaks',
      guid: 'aaaaaaaabbbbccccddddeeeeeeeeeeee',
      versions: [
        { version: '5.2.0.0', targetAbi: '12.0.0.0', sourceUrl: 'https://plugins.invented.example/5.2.0.0/tweaks_12.0.0.zip' },
        { version: '5.2.0.0', targetAbi: '10.11.0.0', sourceUrl: 'https://plugins.invented.example/5.2.0.0/tweaks_10.11.0.zip' },
        { version: '5.1.0.0', targetAbi: '12.0.0.0' },
        { version: '5.1.0.0', targetAbi: '10.11.0.0' },
      ],
    }
    const rows = versionsFor(twelveFirst, '12.4.0')
    expect(rows.map((v) => [v.version, v.targetAbi, v.passedOverAbi])).toEqual([
      ['5.2.0.0', '12.0.0.0', null],
      ['5.1.0.0', '12.0.0.0', null],
    ])
    // 10.11 itself never lists a build for 12 (the server drops it), so the same rule gives the 10.11 build there
    expect(newestCompatible({ ...twelveFirst, versions: twelveFirst.versions.filter((v) => v.targetAbi !== '12.0.0.0') }, '10.11.11')?.targetAbi).toBe('10.11.0.0')
    const oldFirst = {
      name: 'Invented Tabs',
      guid: 'aaaaaaaabbbbccccddddffffffffffff',
      versions: [
        { version: '0.3.3.0', targetAbi: '10.11.11.0' },
        { version: '0.3.3.0', targetAbi: '12.0.0.0' },
        { version: '0.3.3.0', targetAbi: '12.4.0.0' },
        { version: '0.3.3.0', targetAbi: '12.5.0.0' },
      ],
    }
    // Jellyfin 12.4 would install the 10.11.11 build: the row says so, and names the build it passes over
    expect(versionsFor(oldFirst, '12.4.0').map((v) => [v.version, v.targetAbi, v.compatible, v.passedOverAbi])).toEqual([['0.3.3.0', '10.11.11.0', true, '12.4.0.0']])
  })
  it('offers a reinstall of the installed version number (the 12 build of a plugin installed as its 10.11 build), never for a built-in', () => {
    const pkg12 = { name: 'Invented Tweaks', guid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', versions: [{ version: '5.2.0.0', targetAbi: '12.0.0.0' }, { version: '5.2.0.0', targetAbi: '10.11.0.0' }] }
    const installed = { Id: 'aaaaaaaabbbbccccddddeeeeeeeeeeee', Name: 'Invented Tweaks', Version: '5.2.0.0', CanUninstall: true, Status: 'NotSupported' as const }
    const [entry] = mergePlugins([installed], [pkg12], '12.4.0')
    expect(entry?.update).toBeNull()
    expect(entry?.reinstall).toMatchObject({ version: '5.2.0.0', targetAbi: '12.0.0.0' })
    expect(mergePlugins([{ ...installed, CanUninstall: false }], [pkg12], '12.4.0')[0]?.reinstall).toBeNull()
    // no build of that number in the catalogue: nothing to reinstall
    expect(mergePlugins([{ ...installed, Version: '5.0.0.0' }], [pkg12], '12.4.0')[0]?.reinstall).toBeNull()
  })
  it('flags repositories other than the official one', () => {
    expect(isThirdParty('https://repo.jellyfin.org/files/plugin/manifest.json')).toBe(false)
    expect(isThirdParty('https://example.test/manifest.json')).toBe(true)
  })
})

describe('plugin states and names', () => {
  it('reads the status and makes initials', async () => {
    const { pluginState, initials, majorMinor } = await import('./pluginsModel')
    const e = (Status?: string) => ({ id: 'x', name: 'n', description: '', category: null, owner: null, installed: Status ? ({ Status } as never) : null, pkg: null, update: null, builtIn: false })
    expect(pluginState(e('Active'))).toBe('active')
    expect(pluginState(e('Restart'))).toBe('restart')
    expect(pluginState(e('Malfunctioned'))).toBe('failed')
    expect(pluginState(e('NotSupported'))).toBe('notSupported')
    expect(pluginState(e())).toBe('available')
    expect(initials('Playback Reporting')).toBe('PR')
    expect(initials('Trakt')).toBe('T')
    expect(initials('LDAP-Auth')).toBe('LA')
    expect(majorMinor('10.11.11')).toBe('10.11')
  })
})

describe('repository trust (security review LOW-3, LOW-4)', () => {
  it('a package without an address is third party; http is not secure', async () => {
    const { isInsecure, isThirdParty } = await import('./pluginsModel')
    expect(isThirdParty(undefined)).toBe(true)
    expect(isThirdParty('')).toBe(true)
    expect(isThirdParty('https://repo.jellyfin.org/files/plugin/manifest.json')).toBe(false)
    expect(isThirdParty('https://repo.jellyfin.org.evil.test/manifest.json')).toBe(true)
    expect(isInsecure('http://plugins.invented.example/manifest.json')).toBe(true)
    expect(isInsecure('https://plugins.invented.example/manifest.json')).toBe(false)
  })
})
