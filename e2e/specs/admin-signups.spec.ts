// Admin › Users › "Waiting for approval" against our real sign-up routes on the dev server (tools/dev-stack) and the throwaway Jellyfin: the badge, nothing ticked, the name clash, a real account with exactly the ticked library, Reject, the set-up link, Remove of a half-made approval, a reset naming two accounts.
import type { Page } from '@playwright/test'
import { TAG, expect, test } from '../fixtures'
import { signInAs } from '../fixtures/api'
import { devStack, freshDevStack, stackRoute } from '../fixtures/devStack'
import { assertThrowaway, e2eDeviceId, testServerEnv } from '../fixtures/env'

interface JfUser {
  Id: string
  Name: string
  Policy: { EnableAllFolders: boolean; EnabledFolders: string[]; IsHidden: boolean; IsAdministrator: boolean; EnableContentDownloading: boolean; EnableLiveTvAccess: boolean }
}

async function openPanel(page: Page) {
  const panel = page.locator('[data-admin-panel="signups"]')
  await expect(panel).toBeVisible({ timeout: 15_000 })
  return panel
}

/** What a person's browser gets for a ticket: the one-time password, or a refusal. */
async function claim(ticket: string): Promise<{ oneTimePassword: string } | 'refused'> {
  const res = await stackRoute('/wh-api/signup/claim', { ticket })
  return res.ok ? ((await res.json()) as { oneTimePassword: string }) : 'refused'
}

test.describe('Sign-up approval', () => {
  test('approve with exactly the ticked library, reject, set-up link, remove a half-made approval', { tag: [TAG.admin] }, async ({ app, page, adminApi, guard }) => {
    // the made-up half-made account has a made-up id, which Jellyfin refuses as malformed: that counts as already gone
    guard.allow(/http 400 DELETE .*\/Users\/fx-jf-unfinished/, "the made-up request's account id")
    await freshDevStack(page, adminApi, { fixtures: true })
    await app.goto('/admin/users')
    const panel = await openPanel(page)
    // the fixtures: requests to decide, one held by another administrator, half-made ones
    await expect(panel.locator('[data-admin-signup-badge]')).toHaveText(/^\d+$/)
    await expect(panel.locator('[data-admin-signup="fx-approving-other"]')).toContainText('Another administrator is approving this')

    // Approve: nothing is ticked, so the main button waits
    await panel.locator('[data-admin-signup="fx-pending-en"] [data-admin-signup-action="approve"]').click()
    const dialog = page.locator('[data-admin-signup-approve]')
    await expect(dialog).toBeVisible()
    const boxes = dialog.locator('input[type="checkbox"]')
    expect(await boxes.count()).toBeGreaterThan(2)
    for (const box of await boxes.all()) await expect(box).not.toBeChecked()
    const submit = dialog.locator('[data-admin-signup-approve-submit]')
    await expect(submit).toHaveAttribute('aria-disabled', 'true')
    // nothing ticked: Approve is simply off (no hint since the copy review); no summary yet
    await expect(dialog.locator('[data-admin-signup-summary]')).toHaveCount(0)
    // "Requests" is offered next to Downloads and Live TV where the server has Seerr access (the dev stack's stand-in does)
    await expect(dialog.getByRole('checkbox', { name: 'Requests', exact: true })).not.toBeChecked()

    // a name Jellyfin already has is refused
    const users = await adminApi.request<JfUser[]>('GET', '/Users')
    const nameField = dialog.getByRole('textbox', { name: 'Name to sign in with' })
    await nameField.fill(users[0]!.Name.toUpperCase())
    await expect(dialog.locator('[data-admin-signup-name-taken]')).toBeVisible()

    // a fresh name and one library: the account gets exactly that library, hidden, no downloads, no Live TV
    const name = adminApi.name('signup')
    adminApi.track(`user ${name}`, async () => {
      const made = (await adminApi.request<JfUser[]>('GET', '/Users')).find((u) => u.Name === name)
      if (made) await adminApi.request('DELETE', `/Users/${made.Id}`)
    })
    await nameField.fill(name)
    const libraries = dialog.getByRole('group', { name: 'Libraries', exact: true }).locator('label')
    const firstLibrary = libraries.first()
    const libraryName = (await firstLibrary.innerText()).trim()
    await firstLibrary.click()
    // "Requests" is given by our server when the person finishes setting up, not here (security review 17, S1)
    await dialog.getByRole('checkbox', { name: 'Requests', exact: true }).check()
    await expect(submit).not.toHaveAttribute('aria-disabled', 'true')
    // names sit in direction isolates (U+2066-2069) inside the sentence
    const summary = dialog.locator('[data-admin-signup-summary]')
    await expect.poll(async () => (await summary.innerText()).replace(/[⁦-⁩]/g, '')).toContain(`will open ${libraryName} only.`)
    await submit.click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })
    await expect(page.locator('[data-admin-notice="ok"]').filter({ hasText: 'is approved' })).toBeVisible()
    await expect(page.locator('[data-admin-notice]').filter({ hasText: 'Requests will be given when' })).toBeVisible()
    await expect(panel.locator('[data-admin-signup="fx-pending-en"]')).toHaveAttribute('data-state', 'approved')

    const made = (await adminApi.request<JfUser[]>('GET', '/Users')).find((u) => u.Name === name)
    expect(made, 'the account exists').toBeTruthy()
    const folders = await adminApi.request<{ Name: string; ItemId: string }[]>('GET', '/Library/VirtualFolders')
    const wanted = folders.find((f) => f.Name === libraryName)!.ItemId.replace(/-/g, '')
    expect(made!.Policy).toMatchObject({ EnableAllFolders: false, IsHidden: true, IsAdministrator: false, EnableContentDownloading: false, EnableLiveTvAccess: false })
    expect(made!.Policy.EnabledFolders.map((id) => id.replace(/-/g, ''))).toEqual([wanted])

    // Reject: a confirmation, then the request leaves the list
    await panel.locator('[data-admin-signup="fx-pending-he"] [data-admin-signup-action="reject"]').click()
    await page.locator('[data-admin-signup-reject] [data-admin-confirm-ok]').click()
    await expect(panel.locator('[data-admin-signup="fx-pending-he"]')).toHaveCount(0)

    // Copy set-up link: shown once, with the ticket in the fragment
    await panel.locator('[data-admin-signup="fx-approved"] [data-admin-signup-action="link"]').click()
    const link = page.locator('[data-admin-signup-link]')
    await expect(link.getByRole('textbox', { name: 'Set-up link' })).toHaveValue(/\/signup\/finish#t=/)
    await link.locator('[data-admin-signup-link-done]').click()

    // Remove on a half-made approval (its account is not on this server: already gone counts as removed)
    await panel.locator('[data-admin-signup="fx-unfinished"] [data-admin-signup-action="remove"]').click()
    await page.locator('[data-admin-signup-remove] [data-admin-confirm-ok]').click()
    await expect(panel.locator('[data-admin-signup="fx-unfinished"]')).toHaveAttribute('data-state', 'pending')
  })

  test('the sign-ups switch, and the settings page with the waiting list limit and the fixed choices', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
    await freshDevStack(page, adminApi)
    await app.goto('/admin/users')
    const panel = await openPanel(page)
    const toggle = panel.getByRole('switch', { name: 'Sign-ups open' })
    const before = await toggle.isChecked()
    await toggle.click()
    await expect(page.locator('[data-admin-notice="ok"]').filter({ hasText: before ? 'Sign-ups are closed' : 'Sign-ups are open' })).toBeVisible()
    await expect(toggle).toBeChecked({ checked: !before })

    await panel.getByRole('link', { name: 'Sign-up settings' }).click()
    await expect(page).toHaveURL(/\/admin\/users\/signups$/)
    const settings = page.locator('[data-admin-panel="signup-settings"]')
    await expect(settings.getByRole('switch', { name: 'Email on the form' })).toBeDisabled()
    await expect(settings).toContainText('Hidden')
    const limit = settings.getByRole('textbox', { name: 'Waiting list limit' })
    await limit.fill('12')
    await expect(settings.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
    // wrong passwords never lock new accounts by default (owner, O-95): empty reads "Never"
    const lockout = settings.getByRole('textbox', { name: 'Lock new accounts after wrong passwords' })
    await expect(lockout).toHaveValue('')
    await expect(lockout).toHaveAttribute('placeholder', 'Never')
    await lockout.fill('5')
    // both rows now say Saved (the limit's note stays until that row changes again)
    await expect(settings.getByRole('status').filter({ hasText: 'Saved' })).toHaveCount(2)
  })
})

test.describe('Password reset approval', () => {
  test('a locked-out account: approving sets a one-time password that signs in, and unlocks it; one disabled on purpose needs a tick', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
    // locked out the way Jellyfin does it: disabled, with the wrong-password count at the limit
    const victim = await adminApi.createUser('reset')
    const before = await adminApi.request<{ Policy: Record<string, unknown> }>('GET', `/Users/${victim.id}`)
    await adminApi.request('POST', `/Users/${victim.id}/Policy`, { body: { ...before.Policy, IsDisabled: true, LoginAttemptsBeforeLockout: 3, InvalidLoginAttemptCount: 3 } })
    const blocked = await adminApi.createUser('blocked')
    const b0 = await adminApi.request<{ Policy: Record<string, unknown> }>('GET', `/Users/${blocked.id}`)
    await adminApi.request('POST', `/Users/${blocked.id}/Policy`, { body: { ...b0.Policy, IsDisabled: true } })
    // a device signed in to someone else that this account may see (a new account sees every device): asking from it
    // must not count as "signed in on this device" (security fix 2026-12-08)
    const visible = await adminApi.request<{ Items: { Id: string; LastUserId?: string | null }[] }>('GET', '/Devices', { query: { userId: blocked.id } })
    const strangerDevice = visible.Items.find((d) => d.LastUserId && d.LastUserId.replace(/-/g, '') !== blocked.id.replace(/-/g, ''))?.Id
    expect(strangerDevice).toBeTruthy()

    // two requests as the reset form would leave them (kept with their tickets, which only the asking browser has)
    await freshDevStack(page, adminApi)
    const ask = (username: string, deviceId: string) => devStack<{ id: string; ticket: string }>('add', { kind: 'reset', username, note: 'Invented: call me', deviceId, deviceName: 'Chrome on Android' })
    const { id, ticket: askingTicket } = await ask(victim.name, 'wholphin-e2e-never-seen')
    const { id: blockedId } = await ask(blocked.name, strangerDevice!)
    await app.goto('/admin/users')
    const panel = await openPanel(page)
    const row = panel.locator(`[data-admin-signup="${id}"]`)
    await expect(row).toHaveAttribute('data-request', 'reset')
    await expect(row).toContainText('Password reset')

    // disabled on purpose: Approve waits for the explicit tick
    await panel.locator(`[data-admin-signup="${blockedId}"] [data-admin-signup-action="approve"]`).click()
    const dialog = page.locator('[data-admin-signup-reset]')
    await expect(dialog.locator('[data-admin-signup-reset-account="disabled"]')).toBeVisible()
    await expect(dialog.locator('[data-admin-signup-reset-submit]')).toHaveAttribute('aria-disabled', 'true')
    await expect(dialog.locator('[data-admin-signup-reset-device="new"]')).toContainText('Not signed in on this device right now')
    await expect(dialog.locator('[data-admin-signup-reset-via-link]')).toBeVisible()
    await dialog.getByRole('checkbox', { name: /Also enable the account/ }).check({ force: true })
    await expect(dialog.locator('[data-admin-signup-reset-submit]')).not.toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Escape')

    await row.locator('[data-admin-signup-action="approve"]').click()
    // from Jellyfin 12 a lockout is recognised and undone with the reset; before 12 Jellyfin never saves a lockout, so
    // every disabled account counts as disabled on purpose and needs the owner's tick (security review, F03 follow-up)
    const info = (await (await fetch(`${assertThrowaway(testServerEnv().url)}/System/Info/Public`)).json()) as { Version: string }
    if (Number(info.Version.split('.')[0]) >= 12) {
      await expect(dialog.locator('[data-admin-signup-reset-account="locked"]')).toContainText('Locked by wrong passwords')
    } else {
      await expect(dialog.locator('[data-admin-signup-reset-account="disabled"]')).toBeVisible()
      await dialog.getByRole('checkbox', { name: /Also enable the account/ }).check({ force: true })
    }
    await expect(dialog.locator('[data-admin-signup-reset-device="new"]')).toBeVisible()
    // F3: the asking device was never used with this account, so the main action is a link for the owner to send
    await expect(dialog.locator('[data-admin-signup-reset-via-link]')).toBeVisible()
    await expect(dialog.locator('[data-admin-signup-reset-submit]')).toHaveText('Approve and copy link')
    await dialog.locator('[data-admin-signup-reset-submit]').click()
    const linkDialog = page.locator('[data-admin-signup-link]')
    const url = linkDialog.getByRole('textbox', { name: 'Set-up link' })
    await expect(url).toHaveValue(/#t=/, { timeout: 20_000 })
    const freshTicket = /#t=(.+)$/.exec(await url.inputValue())![1]!
    await linkDialog.locator('[data-admin-signup-link-done]').click()
    await expect(row).toHaveAttribute('data-state', 'approved')

    const after = await adminApi.request<{ Policy: { IsDisabled: boolean; InvalidLoginAttemptCount: number } }>('GET', `/Users/${victim.id}`)
    expect(after.Policy).toMatchObject({ IsDisabled: false, InvalidLoginAttemptCount: 0 })
    // the person's side: the asking device's ticket no longer works; the owner's link claims a password that signs in
    // to Jellyfin (that session is signed out again)
    expect(await claim(askingTicket)).toBe('refused')
    const fresh = await claim(freshTicket)
    if (fresh === 'refused') throw new Error('the owner\'s link claims nothing')
    const password = fresh.oneTimePassword
    const res = await signInAs(assertThrowaway(testServerEnv().url), e2eDeviceId('reset-check'), victim.name, password)
    expect(res.status).toBe(200)
    await res.session?.signOut()
  })
})

test.describe('Password reset of a name two accounts share', () => {
  test('two accounts that differ only by Unicode form: the dialog says so and approves nothing', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
    // Jellyfin 10.11 keeps "é" (one letter) and "e" + combining accent apart; the panel compares names in one form (N3)
    const stem = adminApi.name('dup')
    const names = [`${stem}-josé`, `${stem}-josé`]
    const ids: string[] = []
    for (const name of names) {
      const created = await adminApi.request<{ Id: string }>('POST', '/Users/New', { body: { Name: name, Password: `Pw-${Math.random().toString(36).slice(2)}-Aa1` } })
      adminApi.track(`user ${stem}`, async () => void (await adminApi.request('DELETE', `/Users/${created.Id}`)))
      ids.push(created.Id)
    }

    await freshDevStack(page, adminApi)
    const { id: added } = await devStack<{ id: string }>('add', { kind: 'reset', username: names[0]!, note: 'Invented: which one?', deviceId: 'wholphin-e2e-never-seen', deviceName: 'Chrome on Android' })
    await app.goto('/admin/users')
    const panel = await openPanel(page)
    await panel.locator(`[data-admin-signup="${added}"] [data-admin-signup-action="approve"]`).click()
    const dialog = page.locator('[data-admin-signup-reset]')
    await expect(dialog.locator('[data-admin-signup-reset-account="ambiguous"]')).toContainText('More than one account has this name')
    await expect(dialog.locator('[data-admin-signup-reset-submit]')).toHaveAttribute('aria-disabled', 'true')
    await dialog.locator('[data-admin-signup-reset-submit]').click({ force: true })
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    // nothing began: the request still waits, and both accounts are still there
    await expect(panel.locator(`[data-admin-signup="${added}"]`)).toHaveAttribute('data-state', 'pending')
    for (const id of ids) expect((await adminApi.request<{ Id: string }>('GET', `/Users/${id}`)).Id).toBeTruthy()
  })
})
