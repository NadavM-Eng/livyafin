// The user policy field lists' two safety rules, now that they are data: Disable is greyed only on your own account while it is on, and only "can change their own name and password" reads as on when missing.
import { describe, expect, it } from 'vitest'
import type { Field } from '../ui/fieldList'
import * as lists from './userFields'

const disable = (self: boolean, disabledNow: boolean) => lists.profileFields(self, disabledNow).find((f) => f.path[1] === 'IsDisabled')

describe('userFields', () => {
  it('greys Disable only on your own account while it is on', () => {
    expect(disable(true, false)).toMatchObject({ disabled: true })
    expect(disable(false, false)).toMatchObject({ disabled: false })
    // your own account already disabled (by another administrator): you may turn it back on
    expect(disable(true, true)).toMatchObject({ disabled: false })
  })

  it('reads only the own-account switch as on when the server leaves it out', () => {
    // every exported list and single field, plus the profile pair
    const all: Field[] = [...lists.profileFields(false, false), ...Object.values(lists).flatMap((v) => (Array.isArray(v) ? (v as Field[]) : typeof v === 'object' && v && 'path' in v ? [v as Field] : []))]
    expect(all.length).toBeGreaterThanOrEqual(19)
    expect(all.filter((f) => f.kind === 'switch' && f.defaultOn).map((f) => f.path.join('.'))).toEqual(['policy.EnableUserPreferenceAccess'])
  })
})
