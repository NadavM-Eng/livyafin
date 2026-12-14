// A second try only for the known flaky tests of e2e/flaky.json: any other test's first failure stands.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { TestInfo } from '@playwright/test'
import { REPO_ROOT } from './env'

// spec: repo path; title: the title path below the file as the reporter prints it, '*' for every test of the spec
const LIST = JSON.parse(readFileSync(path.join(REPO_ROOT, 'e2e', 'flaky.json'), 'utf8')) as { spec: string; title: string }[]

/** playwright.config.ts gives every test one retry; called first in every test, this ends the retry of a test not on the list. */
export function refuseUnlistedRetry(info: TestInfo): void {
  if (info.retry === 0) return
  const spec = path.relative(REPO_ROOT, info.file).replaceAll(path.sep, '/')
  const title = info.titlePath.slice(1).join(' › ')
  if (!LIST.some((t) => t.spec === spec && (t.title === '*' || t.title === title))) {
    throw new Error(`not retried: "${title}" (${spec}) is not on e2e/flaky.json, so its first failure stands`)
  }
}
