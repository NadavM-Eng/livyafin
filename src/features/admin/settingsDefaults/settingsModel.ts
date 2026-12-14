// The admin side of default settings as pure functions: the settings that follow a person grouped like app Settings, their values in words, the changes to one person's documents, and what applying a preset would change.
import type { UserConfiguration } from '@jellyfin/sdk/lib/generated-client/models'
import { parseManagedDoc, resolveKey, type Layers } from '../../../api/settingsCatalog/layers'
import type { DefaultValue, JellyfinField, JellyfinFields, ManagedDoc, MineDoc, Preset } from '../../../api/settingsCatalog/types'
import { JELLYFIN_FIELDS } from '../../../api/settingsCatalog/types'
import { cleanJellyfinFields, isPortableKey, validPrefValue } from '../../../api/settingsCatalog/values'
import { PREFERENCE_DEFAULTS, PREFERENCE_PORTABILITY, type PreferenceKey, type PreferenceMeta } from '../../../stores/preferences.gen'
import { PREFERENCE_META, PREFERENCE_SCREENS } from '../../../stores/preferencesMeta.gen'
import { titleKeyOf, valueWords, type Translate } from '../../common/prefModel'
import { TOPICS } from '../../common/topics'

export interface SettingDesc {
  key: PreferenceKey
  meta: PreferenceMeta
  titleKey: string
}

export interface SettingGroup {
  /** string key of the group title: a subject of the app's Settings, or the page where the person sets them */
  titleKey: string
  settings: SettingDesc[]
}

/** Not editable from the panel: a list of item types with no option list to choose from. */
const NOT_EDITABLE: ReadonlySet<string> = new Set(['searchExcludedTypes'])

/** A Settings row that opens a page of its own stands for that page's settings. */
const PAGE_OF: Readonly<Record<string, string>> = {
  'SubtitleSettings(hdr=false)': 'SUBTITLE_STYLE',
  'Settings(SKIP_SEGMENTS)': 'SKIP_SEGMENTS',
  'Settings(SCREENSAVER)': 'SCREENSAVER',
  'Settings(HDR_FORMATS)': 'HDR_FORMATS',
  HomeSettings: 'HOME_SETTINGS_GLOBAL',
}

/** Options a person sets on a page of the app, not in Settings: after the subjects, under that page's name. */
const PAGE_OPTIONS: readonly { screen: string; titleKey: string }[] = [
  { screen: 'LIVE_TV_VIEW_OPTIONS', titleKey: 'live_tv' },
  { screen: 'SEARCH_VIEW_OPTIONS', titleKey: 'search' },
  { screen: 'MUSIC_VIEW_OPTIONS', titleKey: 'now_playing' },
]

const META_BY_ID = new Map(PREFERENCE_META.map((m) => [m.id, m]))

/** The rows of one upstream screen in its order: its groups, then each row's place. */
function screenRows(screen: string): PreferenceMeta[] {
  const groups = (PREFERENCE_SCREENS as Record<string, { groups?: readonly string[] }>)[screen]?.groups ?? []
  const at = (m: PreferenceMeta) => m.screens.find((s) => s.screen === screen)!
  return PREFERENCE_META.filter((m) => m.screens.some((s) => s.screen === screen)).sort(
    (a, b) => groups.indexOf(at(a).group ?? '') - groups.indexOf(at(b).group ?? '') || at(a).order - at(b).order,
  )
}

function editable(meta: PreferenceMeta): SettingDesc | null {
  const key = meta.key
  if (!key || PREFERENCE_PORTABILITY[key] !== 'portable' || NOT_EDITABLE.has(key)) return null
  const titleKey = titleKeyOf(meta)
  return titleKey ? { key, meta, titleKey } : null
}

/**
 * The settings that follow a person under the subjects of the app's Settings, with their names and in their order
 * (topics.ts), then the options people set on other pages. Rows with nothing to set for someone else (sign out,
 * password, picture, PIN, Quick Connect, version, logs) and settings kept per device are not here.
 */
export function portableGroups(): SettingGroup[] {
  const group = (titleKey: string, rows: readonly PreferenceMeta[]): SettingGroup => ({
    titleKey,
    settings: rows.map(editable).filter((d): d is SettingDesc => d !== null),
  })
  const subjects = TOPICS.map((topic) =>
    group(
      topic.titleKey,
      topic.sections.flatMap((s) => s.rows).flatMap((id) => {
        const meta = META_BY_ID.get(id)
        const page = meta?.destination ? PAGE_OF[meta.destination] : undefined
        return page ? screenRows(page) : meta ? [meta] : []
      }),
    ),
  )
  return [...subjects, ...PAGE_OPTIONS.map((p) => group(p.titleKey, screenRows(p.screen)))].filter((g) => g.settings.length > 0)
}

export interface ValueTextContext {
  t: Translate
  /** a language code's name (cultures from Jellyfin), or null */
  languageName?: (code: string) => string | null
  /** a UI locale tag's name, or null */
  localeName?: (tag: string) => string | null
}

/** A value as the person would read it in Settings. */
export function valueText(desc: SettingDesc, value: unknown, ctx: ValueTextContext): string {
  const { t } = ctx
  const { key, meta } = desc
  if (key === 'userInterfaceLanguage') return value == null ? t('web_admin_settings_device_language') : (ctx.localeName?.(String(value)) ?? String(value))
  if (key === 'preferredAudioLang' || key === 'preferredSubtitleLang') {
    if (value === '' || value == null) return t('web_admin_settings_use_profile')
    if (value === '_any-language') return t('any_language')
    return ctx.languageName?.(String(value)) ?? String(value)
  }
  if (meta.widget === 'slider' && typeof value === 'number' && meta.valueList && !meta.valueList.includes(value)) return t('web_admin_settings_no_limit')
  if (Array.isArray(value) && !value.length) return t('web_admin_settings_none')
  return valueWords(meta, value, t) ?? (Array.isArray(value) ? value.join(', ') : String(value))
}

/** The built-in preset's name in the panel's language; a preset the owner named keeps that name. */
export function presetName(preset: Pick<Preset, 'id' | 'name'>, t: (k: string) => string): string {
  return preset.id === 'hebrew' && preset.name === 'Hebrew viewers' ? t('web_admin_settings_preset_hebrew') : preset.name
}

export function builtinValue(key: PreferenceKey): unknown {
  return PREFERENCE_DEFAULTS[key]
}

// ---------------------------------------------------------------------------------------------
// One person's documents

export interface PersonDocs {
  mine: MineDoc
  managed: ManagedDoc
}

export function personLayers(docs: PersonDocs, defaults: Record<string, DefaultValue>): Layers {
  return { mine: docs.mine.values, managed: docs.managed.values, defaults }
}

/** What the person sees for `key` on a device with no "only on this device" for it, and where it comes from. */
export function personValue(key: PreferenceKey, layers: Layers) {
  const r = resolveKey(key, layers)
  return r ?? { value: PREFERENCE_DEFAULTS[key], source: 'builtin' as const, at: 0 }
}

/** Sets one value for the person, as the administrator, now. A value the person's app would drop is refused here. */
export function setManaged(json: string | null, key: string, value: unknown, at: number, by = 'admin'): string {
  if (!isPortableKey(key) || !validPrefValue(key, value)) throw new Error(`not a valid value for ${key}`)
  const doc = parseManagedDoc(json)
  doc.values[key] = { v: value, at, by }
  return JSON.stringify(doc)
}

/** Takes back a value the administrator set; the person's own choice or the default shows again. */
export function removeManaged(json: string | null, key: string): string {
  const doc = parseManagedDoc(json)
  delete doc.values[key]
  return JSON.stringify(doc)
}

/** One waiting change on a person's page: a value for them, or back to their own (your value taken back). */
export type DraftEntry = { kind: 'set'; value: unknown } | { kind: 'back' }

/** Applies the page's waiting changes to the person's administrator document in one write. */
export function applyPersonDraft(json: string | null, draft: Readonly<Record<string, DraftEntry>>, at: number): string {
  let out = json
  for (const [key, d] of Object.entries(draft)) out = d.kind === 'set' ? setManaged(out, key, d.value, at) : removeManaged(out, key)
  return out ?? JSON.stringify(parseManagedDoc(null))
}

/** What the person would see for `key` once your value for them is taken back. */
export function personValueWithoutYours(key: PreferenceKey, layers: Layers) {
  const managed = { ...layers.managed }
  delete managed[key]
  return personValue(key, { ...layers, managed })
}

/** Writes a preset's app settings into the person's administrator document, each marked with the preset. */
export function applyPresetManaged(json: string | null, preset: Pick<Preset, 'id' | 'prefs'>, at: number): string {
  const doc = parseManagedDoc(json)
  for (const [k, v] of Object.entries(preset.prefs)) doc.values[k] = { v, at, by: `preset:${preset.id}` }
  doc.presets = [...doc.presets.filter((p) => p !== preset.id), preset.id]
  return JSON.stringify(doc)
}

/**
 * The person's Jellyfin configuration with the preset's fields; every other field as it was. Only the seven fields a
 * preset may set get through, whatever the caller passes (security review F2).
 */
export function applyPresetJellyfin(config: UserConfiguration, fields: JellyfinFields): UserConfiguration {
  return { ...config, ...cleanJellyfinFields(fields) }
}

/** The app's own "use your profile setting" overrides: they only repeat the Jellyfin lines of a preset. */
export const PROFILE_OVERRIDES: ReadonlySet<string> = new Set(['preferredAudioLang', 'preferredSubtitleLang', 'subtitleMode'])

/** One line of a preset for one person, Now → After. */
export type PresetLine = { from: unknown; to: unknown; changes: boolean } & ({ kind: 'app'; key: string } | { kind: 'jellyfin'; key: JellyfinField })

/** A preset's lines for one person: its app settings, then its Jellyfin fields; a profile override only when it changes. */
export function presetLines(preset: Pick<Preset, 'prefs' | 'jellyfin'>, layers: Layers, config: UserConfiguration | undefined): PresetLine[] {
  const out: PresetLine[] = []
  for (const [k, to] of Object.entries(preset.prefs)) {
    const from = personValue(k as PreferenceKey, layers).value
    const changes = JSON.stringify(from) !== JSON.stringify(to)
    if (changes || !PROFILE_OVERRIDES.has(k)) out.push({ kind: 'app', key: k, from, to, changes })
  }
  for (const f of JELLYFIN_FIELDS) {
    if (!(f in preset.jellyfin)) continue
    const to = preset.jellyfin[f]
    const from = (config as Record<JellyfinField, unknown> | undefined)?.[f]
    out.push({ kind: 'jellyfin', key: f, from, to, changes: (from ?? '') !== (to ?? '') })
  }
  return out
}
