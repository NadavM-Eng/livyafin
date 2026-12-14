// The admin settings pages' field lists (docs/spec/admin/field-lists-plan.md): one row per setting (where it is stored, its kind, limits and text keys), and the pure reads behind the renderer and the page's Save bar names.
import type { SelectOption } from '../../../ui/web/Select'
import type { PathChange, PathSegment } from '../api/configQueue'

interface FieldBase {
  /** Where it is stored in the page's draft: ['MinResumePct'], ['TrickplayOptions', 'Interval']. */
  path: readonly PathSegment[]
  /** Its i18n key; also its name in the Save bar's list of changes. */
  label: string
  /** A help line under the label: `true` for `${label}_help`, or another key (one help shared by several fields). */
  help?: true | string
}

export type Field =
  | (FieldBase & {
      kind: 'switch'
      /** Under the switch above it. */
      indent?: true
      /** A missing value reads as on (Jellyfin's own default for it). */
      defaultOn?: true
      disabled?: boolean
    })
  | (FieldBase & {
      kind: 'number'
      min: number
      max?: number
      /** A symbol shown after the number ("%", "ms"). */
      unit?: string
      /** The unit's i18n key, for a unit that is a word. */
      unitKey?: string
      /** An emptied box saves the minimum (default 0). */
      empty?: 'min'
      /** Shown in an empty box (already translated: "Auto"). */
      placeholder?: string
    })
  | (FieldBase & {
      kind: 'text'
      width: number
      maxLength?: number
      /** Shown in an empty box (already in words: the server's own name). */
      placeholder?: string
    })
  | (FieldBase & {
      kind: 'select'
      /** Shown while the server has no value. */
      fallback: string
      width: number
      /** The select's marker (`data-admin-select`). */
      name?: string
      /** The '' choice ("Server default") saves null. */
      emptyIsNull?: true
    } & (
        | {
            options: readonly string[]
            /** Each option's text is `${optionLabel}${value}`. */
            optionLabel: string
          }
        /** Ready-made options, from a query (the server's languages). */
        | { choices: readonly SelectOption[] }
      ))

/** What is wrong across fields (min ≥ max): the message shows under the first field, and every field is marked invalid. */
export interface FieldProblem {
  fields: readonly string[]
  message: string
}

/** The field's marker and Save-bar key: the last part of its path. */
export const fieldKey = (f: Pick<Field, 'path'>) => String(f.path[f.path.length - 1])

/** Whether a change touches the field (a list field's change has a deeper path). */
export const fieldChanged = (changes: readonly PathChange[], path: readonly PathSegment[]) =>
  changes.some((c) => path.every((s, i) => c.path[i] === s))

/** The label key of each field, by `fieldKey` or by a page's own key (its whole path, where sections share field names). */
export const labelKeys = (fields: readonly Field[], keyOf: (f: Field) => string = fieldKey): Record<string, string> => Object.fromEntries(fields.map((f) => [keyOf(f), f.label]))

export function fieldProblem(problems: readonly FieldProblem[], key: string): { error: string | null; invalid: boolean } {
  return {
    error: problems.find((p) => p.fields[0] === key)?.message ?? null,
    invalid: problems.some((p) => p.fields.includes(key)),
  }
}

export function valueAt(value: unknown, path: readonly PathSegment[]): unknown {
  let v = value
  for (const s of path) v = v == null ? undefined : (v as Record<PathSegment, unknown>)[s]
  return v
}
