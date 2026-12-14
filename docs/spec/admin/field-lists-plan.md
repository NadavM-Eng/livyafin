# Admin settings pages from field lists: plan

**Status:** approved. Done: Playback (pilot), Server General, Library defaults, the user panels with Library access (`DraftSwitch` gone), and the library option panels. Paused here (2026-12-14, usage); next is step 6, Live TV recording with the `path` kind, then Transcoding and Network (Network with the security engineer). Each step keeps the three proofs: pictures, e2e, and the saved body byte for byte on the throwaway server. The scripts are in dev/local/refactor-2026-12-12/tool/ (playback-fields.ts and its siblings).

**Idea:** a settings page becomes a table of fields plus one renderer. Each field says its config path, kind, limits, label and help keys. A new Jellyfin setting is then one row in that table. The page adds only the parts that are not plain fields.

**Prior art in this tree:** Network already works this way. `network/networkModel.ts` has `NET_FIELDS`, 23 rows with six kinds plus `restart` and `risky` marks. Its page renders them with one `switch`. The plan generalises that table instead of inventing a second one.

## 1. Inventory (line counts at 4107bfc)

| File | Lines | Fit | Parts that are not plain fields |
|---|---|---|---|
| playback/PlaybackPage | 204 | good: 17 rows (numbers with units and limits, switches, enum selects) | transcoding summary link; trickplay widths (whole numbers in a text field); tile W×H (two numbers in one row); rule "resume min < max" |
| server/ServerGeneralPanel | 39 | good: text, select (languages from the server), switch, 2 numbers | none |
| libraries/LibraryDefaultsPage | 180 | good: 12 rows over 3 configs (system, metadata, nfo) | none (selects whose options come from a query) |
| users/UserProfile, UserPlayback, UserPermissions panels | 23 + 49 + 78 | good: mostly switches (`DraftSwitch`), 2 numbers, 2 selects | none |
| users/UserSignInPanel | 71 | mostly | the password dialog row |
| users/UserLimitsPanel, UserLibraryAccessPanel | 87 + 86 | partly | TagRow, hours dialog, choose-library dialogs |
| libraries/Library General, Images, Metadata, Subtitles, Extraction panels | 65 + 45 + 52 + 66 + 43 | good | ProviderList (ordered providers) in four of them |
| livetv/RecordingPanel | 122 | good | folder pickers |
| playback/TranscodingPage | 272 | good, but rows show and hide with the hardware type | codec CheckList, temp folder picker |
| network/NetworkPage + networkModel | 231 + 106 | already a field list | the review dialog and its "can I still reach it" tick |

The good and partial fits total 1,829 lines, `ui/DraftSwitch` included.

These stay custom:
- **settingsDefaults/PersonSettingsPage (360):** it is already descriptor-driven, over the app's own preferences rather than Jellyfin config.
- **maintenance/LogsPage (199):** a table, with two setting rows.
- **Pages made of dialogs or tables rather than form rows:**
  - Branding (CSS and splash dialogs)
  - library folders
  - tuners and providers
  - API keys
  - plugin repositories
  - the waiting list

## 2. The field-list shape (only what the pages use)

The shape as built for the pilot (`ui/fieldList.ts`) has three kinds. Each option has a user on the Playback page:

```ts
type Field = { path: readonly PathSegment[]; label: string; help?: true } & (   // label: i18n key, also the Save bar's name; help: `${label}_help`
  | { kind: 'switch' }
  | { kind: 'number'; min: number; max?: number; unit?: string; unitKey?: string; empty?: 'min' }   // whole numbers; an emptied box saves 0, or the minimum
  | { kind: 'select'; options: readonly string[]; optionLabel: string; fallback: string; width: number; name: string }  // option text `${optionLabel}${value}`
)
```

**Renderer:** `ui/FieldRows.tsx`, about 35 lines.
- It takes `fields`, the draft and `problems`, and maps each field to the kit's `SwitchRow`, or to a `FormRow` holding a `NumberField` or a `Select`.
- A field's unsaved-change dot comes from `draft.changes` by path.
- The row marker is `field={last path segment}`, so `data-admin-field` stays the same and today's e2e selectors still match.
- An error takes the help line's place, as each page does by hand today.

**Pure helpers:** `ui/fieldList.ts`, with one unit test.
- `labelKeys(fields)` feeds the Save bar's names. It replaces the hand-made label tables: Playback's `LABELS`, and later Library defaults' `NAMES`.
- `fieldChanged` finds a change at the field or below it.
- `fieldProblem` gives the error line, which shows under a problem's first field, and the invalid mark, which goes on every field the problem names.

**Validation:**
- Per-field limits come from `min` and `max`; `NumberField` already enforces them.
- A rule across fields is the page's `problems: { fields, message }[]`. On Playback this is resume min < max. Network's `netProblems` has the same shape.

**Draft and save:** `useDraft` and `useDraftSave` stay as they are, along with each page's existing save call. The field list only renders and names fields.

**Text and RTL:** the renderer adds no strings. Labels and help come from the existing keys. RTL comes from `FormRow`, which uses logical properties.

**Kinds and options added later, each only with the page that uses it:**

| Kind or option | Added with | Its users |
|---|---|---|
| `text` (TextInput) | Server General | server name, library names |
| `options` from a query | Server General | languages, countries, cultures |
| `placeholder`, `help` as another key | Server General | the "Auto" limits share one help line; the name's placeholder is the server's own name |
| `labelKeys` by whole path | Library defaults | its three sections (system, metadata, nfo) keep the Save bar names by `section.key` |
| `indent`, `defaultOn`, `disabled` on a switch | user panels | the transcoding sub-switches; "can change their own name and password" (on when missing); Disable greyed on your own account. `DraftSwitch` is gone (its last users, the library panels and Library access's two switches, moved) |
| `scale` (and decimals) | later | streaming limit in Mbit/s, on Playback and the user page; minutes on Live TV. Both streaming-limit rows stay hand-written with their own rounding (Playback: 2 decimals, truncated; user page: 1 decimal, rounded); making them one rule is a later "one wins" for the owner |
| `emptyIsNull` on a select | Library panels | a library's language and country: "Server default" saves null |
| `multi` (CheckList) | not yet | the library panels' savers ("none available" when empty) and subtitle languages (with an add-a-language picker) are not plain lists, so they stay hand-written; it waits for a plain user (Transcoding's codecs) |
| `path` (FolderBrowser) | Live TV recording | recording paths, transcoding temp, server paths |
| `show(value)` | Transcoding | the rows that depend on the hardware type |
| `restart` and `risky` marks | Network | Network only |
| `list` and `password` | Network | Network only; its port kind becomes a number from 1 to 65535 |

**Custom rows:** a page puts its custom rows in JSX between two field lists. No `kind: 'custom'`.

## 3. Pilot: the Playback page

**Why Playback:** it is the most typical page. It has 17 rows, 13 of them of the three basic kinds, help keys, units and limits, one rule across fields, and a hand-made `LABELS` table that repeats every label key. It saves only the server configuration, so a mistake there locks nobody out, unlike Network.

**Before:** each row is written out by hand:
```tsx
<SwitchRow label={t('web_admin_playback_tp_hw_decoding')} checked={!!tp.EnableHwAcceleration}
  onChange={(v) => setT('EnableHwAcceleration', v)} changed={changed('EnableHwAcceleration')} field="EnableHwAcceleration" />
```
Every key is also listed a second time in `LABELS`.

**After:** `playback/playbackFields.ts` holds four short lists: resume, trickplay generation, and the trickplay pictures before and after the two drawn rows. One row is:
```ts
{ path: ['TrickplayOptions', 'EnableHwAcceleration'], kind: 'switch', label: 'web_admin_playback_tp_hw_decoding' },
```
The page renders them with:
```tsx
<FieldRows fields={RESUME_FIELDS} draft={draft} problems={problems} />
```
- The summary link, the streaming limit (its Mbit/s rounding waits for the owner's choice), the widths row and the tile row stay JSX.
- `num`, `tpNum` and `setC` go. `LABELS` keeps only the four drawn rows; its 14 field entries come from `labelKeys`.
- Size: the page went from 204 lines to 160, plus 32 lines of fields. The renderer and helpers, about 100 lines with comments, are paid for once.

**Proof that nothing changed**, each run on HEAD's code and on the patch:
1. **Pictures:** wide and phone, Blue theme, English and Hebrew, with element boxes plus a pixel diff. Three states: untouched, with changes (dots and Save bar names), and with errors (resume min ≥ max, bad widths).
2. **e2e:** `admin-playback.spec.ts` as it is, plus `admin-smoke`.
3. **The saved config, byte for byte, on 8098:**
   - A script changes every field on the page through the UI and presses Save.
   - It records the request body of `POST /System/Configuration` and the `GET` read back afterwards.
   - The two runs must be identical.
   - The config is snapshotted first and restored after.
4. **Behaviour that differs today:** the two bitrate fields do not round the same way.
   - Playback shows 2 decimals and truncates when saving.
   - The user page shows 1 decimal and rounds.
   - In the pilot, Playback keeps its own rounding. Making them one `scale` rule is a "one wins" for the owner, decided when the user panels move.

## 4. Order for the rest

1. Playback (the pilot).
2. Server General.
3. Library defaults.
4. User Profile, Playback and Permissions, then SignIn; Library access's two switches after step 5, and with them `DraftSwitch` went.
5. The five library option panels. ProviderList stays a custom row.
6. Live TV recording.
7. Transcoding.
8. Network: `NET_FIELDS` moves onto the shared shape, and the review dialog stays custom.
9. Limits and Library access: only their plain rows. The tags, hours and choose dialogs stay custom.

Each step is one patch with the same three proofs. A step that saves nothing, or needs a kind no page uses, does not happen.

## 5. Rows from the web kit

- The renderer is the only file that draws `FormRow`, `SwitchRow`, `NumberField`, `Select` and `TextInput` for these pages.
- If web kit step 11 folds SettingRow's extras into one FormRow, only `FieldRows.tsx` follows.
- The pilot can start before step 11 is decided. Its change would be one file.
