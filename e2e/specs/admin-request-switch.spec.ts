// The "Can request content" switch on a person's admin page, against our real routes on the dev server and the Seerr stand-in (tools/dev-stack): off and on (with the auto-approve line), turning it on and off, a Seerr administrator, a shared account, one left without a password ("Has a password now") and Seerr not answering; pictures of each, and one in Hebrew.
import { TAG, expect, test } from '../fixtures'
import type { AdminApi } from '../fixtures/adminApi'
import { devStack, freshDevStack } from '../fixtures/devStack'

/** Jellyfin's switch "Can change their own name and password": off makes the account a shared one. */
async function setSelfEdit(adminApi: AdminApi, id: string, on: boolean) {
  const { Policy } = await adminApi.request<{ Policy: Record<string, unknown> }>('GET', `/Users/${id}`)
  await adminApi.request('POST', `/Users/${id}/Policy`, { body: { ...Policy, EnableUserPreferenceAccess: on } })
}

test('Can request content: every state of the switch, and turning it on and off', { tag: [TAG.admin] }, async ({ app, page, adminApi, guard }) => {
  // while Seerr does not answer (on purpose, below), our server answers the person's read with a 502
  guard.allow(/http 502 GET .*\/wh-api\/seerr-access\/admin\/person\//, 'Seerr made unreachable on purpose')
  // a throwaway person with a password, not yet in Seerr
  const { id } = await adminApi.createUser('requests')
  await freshDevStack(page, adminApi)
  await app.goto('/admin/users')
  await app.setPreference('userInterfaceLanguage', null)
  const root = app.pageRoot
  const users = page.url()

  await root.locator(`[data-admin-user="${id}"]`).getByRole('link').first().click()
  await expect(page).toHaveURL(new RegExp(`/admin/users/${id}`))
  const row = root.locator('[data-admin-field="seerr-request"]')
  const sw = row.getByRole('switch')
  const shot = async (name: string) => {
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) })
  }
  /** The page reads the person fresh each time it is shown: leave and come back inside the app. */
  const reopen = async () => {
    await page.goBack()
    await expect(page).toHaveURL(users)
    await page.goForward()
    await expect(row).toBeVisible({ timeout: 10_000 })
  }

  // off, then on (the same grant as approving an ask), then off again (revoke)
  await expect(sw).not.toBeChecked({ timeout: 10_000 })
  await shot('off')
  await sw.click()
  await expect(sw).toBeChecked({ timeout: 10_000 })
  await expect(page.locator('[data-admin-notice="ok"]').last()).toBeVisible()
  await sw.click()
  await expect(sw).not.toBeChecked({ timeout: 10_000 })

  // on, with requests that approve themselves
  await devStack('person', { jellyfinUserId: id, seerr: 'can_request', autoApprove: 'all' })
  await reopen()
  await expect(sw).toBeChecked()
  await expect(row).toContainText('approve themselves')
  await shot('on-auto-approve')

  // a Seerr administrator: no switch, one line why
  await devStack('person', { jellyfinUserId: id, seerr: 'admin' })
  await reopen()
  await expect(sw).toHaveCount(0)
  await expect(row).toContainText('Seerr administrator')
  await shot('seerr-admin')

  // a shared account: off and disabled, with the reason
  await devStack('person', { jellyfinUserId: id, seerr: 'none' })
  await setSelfEdit(adminApi, id, false)
  await reopen()
  await expect(sw).toBeDisabled()
  await expect(row).toContainText('shared account')
  await shot('shared')

  // left without a password (Jellyfin 12 cannot tell): no switch, and "Has a password now" takes them off the list
  await setSelfEdit(adminApi, id, true)
  await devStack('noPassword', { jellyfinUserId: id, on: true })
  await reopen()
  const hasPassword = row.locator('[data-admin-row-action="has-password"]')
  await expect(hasPassword).toBeVisible()
  await shot('no-password')
  await hasPassword.click()
  await expect(sw).not.toBeChecked({ timeout: 10_000 })
  await expect(sw).toBeEnabled()

  // Seerr not answering: off and disabled, with the connection's own words
  await devStack('connection', { state: 'unreachable' })
  await reopen()
  await expect(sw).toBeDisabled()
  await expect(row).toContainText("Seerr didn't answer")
  await shot('seerr-down')

  // Hebrew, right to left
  await devStack('connection', { state: 'ok' })
  await devStack('person', { jellyfinUserId: id, seerr: 'can_request', autoApprove: 'movies' })
  try {
    await app.setPreference('userInterfaceLanguage', 'he')
    await reopen()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(row).toContainText('יכול לבקש תוכן')
    await shot('hebrew-on')
  } finally {
    await app.setPreference('userInterfaceLanguage', null).catch(() => undefined)
  }
})

test('Without a password: the list shows what Seerr itself allows, and the switch turns it off', { tag: [TAG.admin] }, async ({ app, page, adminApi }) => {
  // an account left without a password that Seerr itself still lets request
  const person = await adminApi.createUser('no-password')
  await freshDevStack(page, adminApi)
  await devStack('person', { jellyfinUserId: person.id, seerr: 'can_request' })
  await devStack('noPassword', { jellyfinUserId: person.id, name: person.name, on: true })
  await app.goto('/admin/users')
  await app.setPreference('userInterfaceLanguage', null)
  const root = app.pageRoot
  const toggle = root.locator('[data-admin-no-password-toggle]')
  await expect(toggle).toBeVisible({ timeout: 10_000 })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  const entry = root.locator('[data-admin-no-password-row]').first()
  const sw = entry.getByRole('switch')
  await expect(sw).toBeChecked({ timeout: 10_000 })
  await expect(entry).toContainText('Seerr itself still lets them request')
  await expect(entry.locator('[data-admin-row-action="has-password"]')).toBeVisible()
  await entry.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: test.info().outputPath('no-password-list.png') })
  await sw.click()
  await expect(sw).not.toBeChecked({ timeout: 10_000 })
  await expect(sw).toBeDisabled()
})
