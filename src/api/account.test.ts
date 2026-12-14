// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import type { Api } from '@jellyfin/sdk'
import type { UserDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useSessionStore, upsertUser, getUser } from '../stores/session'
import { accountFailure, applyHasPassword, applyNewPicture, pictureFailure, applyNewName, cleanName, mayEditOwnAccount, nameProblem, ownPasswordState, passwordProblem } from './account'

const S = 'a'.repeat(32)
const U = 'b'.repeat(32)
const http = (status: number) => ({ response: { status } })

describe('name checks', () => {
  it('trims, normalises and applies the sign-up rules', () => {
    expect(cleanName('  Noa  ')).toBe('Noa')
    expect(nameProblem(' Noa ')).toBeNull()
    expect(nameProblem('נועה כהן')).toBeNull()
    expect(nameProblem('   ')).toBe('length')
    expect(nameProblem('N')).toBe('length')
    expect(nameProblem('a/b?')).toBe('chars')
    expect(nameProblem('..')).toBe('chars')
    expect(nameProblem('...')).toBe('chars')
    expect(nameProblem('a.b')).toBeNull()
    expect(nameProblem('Pаul')).toBe('script') // Cyrillic а
    expect(nameProblem('Νoa')).toBe('script') // Greek Ν
    expect(nameProblem('Noa נועה')).toBeNull()
    expect(nameProblem('Дана')).toBeNull()
    expect(nameProblem('noa', 'Noa')).toBe('case')
    expect(nameProblem('Noa', 'Noa')).toBeNull()
    expect(nameProblem('Noam', 'Noa')).toBeNull()
  })
})

describe('password checks', () => {
  it('needs something, typed twice; any length is fine', () => {
    expect(passwordProblem('', '')).toBe('empty')
    expect(passwordProblem('a', 'b')).toBe('mismatch')
    expect(passwordProblem('a', 'a')).toBeNull()
  })
})

describe('Jellyfin answers', () => {
  it('maps them to plain codes', () => {
    expect(accountFailure(http(400), 'name')).toBe('name-unavailable')
    expect(accountFailure(http(403), 'name')).toBe('not-allowed')
    expect(accountFailure(new Error('x'), 'name')).toBe('failed')
    expect(accountFailure(http(403), 'password')).toBe('wrong-password')
    expect(accountFailure(http(500), 'password')).toBe('failed')
  })
  it('tells a refused picture from a failed one', () => {
    expect(pictureFailure(http(403))).toBe('not-allowed')
    expect(pictureFailure(http(500))).toBe('failed')
    expect(pictureFailure(new Error('x'))).toBe('failed')
  })
  it('hides the rows only where preference access is switched off', () => {
    expect(mayEditOwnAccount({ Policy: { EnableUserPreferenceAccess: false } })).toBe(false)
    expect(mayEditOwnAccount({ Policy: { EnableUserPreferenceAccess: true } })).toBe(true)
    expect(mayEditOwnAccount({})).toBe(true)
  })
  it('knows whether the account has a password on 10.11, and that 12 does not say', () => {
    expect(ownPasswordState({ HasPassword: true }, '10.11.11')).toBe('set')
    expect(ownPasswordState({ HasPassword: false }, '10.11.11')).toBe('none')
    expect(ownPasswordState({}, '10.11.11')).toBe('set')
    expect(ownPasswordState({ HasPassword: false }, null)).toBe('none')
    // Jellyfin 12 answers true for everyone (UserDto.cs, v12.4)
    expect(ownPasswordState({ HasPassword: true }, '12.4.0')).toBe('unknown')
    expect(ownPasswordState({ HasPassword: false }, '12.4.0')).toBe('unknown')
  })
})

describe('the browser follows', () => {
  beforeEach(() => {
    useSessionStore.setState({ servers: {}, users: {}, current: null })
    upsertUser({ id: U, serverId: S, name: 'Old', accessToken: 't', primaryImageTag: null, pin: null, requireLogin: false, lastUsed: null })
    const user = getUser(S, U)!
    useSessionStore.setState({
      current: { server: { id: S, name: null, url: 'x', version: null, lastUsed: null }, user, userDto: { Id: U, Name: 'Old', HasPassword: false } as UserDto, api: {} as Api },
    })
  })
  it('renames the saved user and the open session', () => {
    applyNewName(S, U, 'New')
    expect(getUser(S, U)?.name).toBe('New')
    expect(useSessionStore.getState().current?.user.name).toBe('New')
    expect(useSessionStore.getState().current?.userDto.Name).toBe('New')
  })
  it('shows a new picture and then none, in the saved user and the open session', () => {
    applyNewPicture(S, U, 'abc')
    expect(getUser(S, U)?.primaryImageTag).toBe('abc')
    expect(useSessionStore.getState().current?.user.primaryImageTag).toBe('abc')
    expect(useSessionStore.getState().current?.userDto.PrimaryImageTag).toBe('abc')
    applyNewPicture(S, U, null)
    expect(getUser(S, U)?.primaryImageTag).toBeNull()
    expect(useSessionStore.getState().current?.user.primaryImageTag).toBeNull()
  })
  it('knows the account has a password after one is set, and stops signing it in with one press', () => {
    useSessionStore.setState((s) => ({ users: { ...s.users, [`${S}:${U}`]: { ...s.users[`${S}:${U}`], emptyPassword: true } } }))
    applyHasPassword(U)
    expect(useSessionStore.getState().current?.userDto.HasPassword).toBe(true)
    expect(getUser(S, U)?.emptyPassword).toBe(false)
    // the open session keeps its token
    expect(useSessionStore.getState().current?.user.accessToken).toBe('t')
  })
})
