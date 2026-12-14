// The write guard every Playwright context gets from tools/quiet-playwright.mjs: a page's account and session writes are refused by default, sign-in and sign-out pass, and a context that opts out may write.
/// <reference lib="dom" />
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { chromium } from '@playwright/test'
import { afterAll, beforeAll, expect, it } from 'vitest'

const arrived: string[] = []
const server = createServer((req, res) => {
  arrived.push(`${req.method} ${req.url}`)
  res.setHeader('content-type', req.url === '/' ? 'text/html' : 'application/json')
  res.end(req.url === '/' ? '<!doctype html><title>write guard</title>' : '{}')
})
let base = ''
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((done) => server.close(() => done())))

// without a downloaded browser (a bare CI install) there is nothing to drive
it.skipIf(!existsSync(chromium.executablePath()))('refuses a page’s account and session writes unless its context opts out', async () => {
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] })
  const tryAll = async (optOut: boolean) => {
    const context = await browser.newContext()
    if (optOut) await context.addInitScript(() => void ((globalThis as { __wwAccountWrites?: boolean }).__wwAccountWrites = true))
    const page = await context.newPage()
    await page.goto(base)
    const outcome = await page.evaluate(async () => {
      const viaFetch = (method: string, url: string) => fetch(url, { method }).then(() => 'sent', () => 'refused')
      const viaXhr = (method: string, url: string) =>
        new Promise<string>((done) => {
          const x = new XMLHttpRequest()
          x.open(method, url)
          x.onload = () => done('sent')
          x.onerror = () => done('refused')
          try {
            x.send('{}')
          } catch {
            done('refused')
          }
        })
      return {
        rename: await viaFetch('POST', '/Users?userId=u1'),
        policy: await viaXhr('POST', '/Users/u1/Policy'),
        message: await viaFetch('POST', '/Sessions/s1/Message'),
        read: await viaFetch('GET', '/Users/u1'),
        signIn: await viaXhr('POST', '/Users/AuthenticateByName'),
        signOut: await viaFetch('POST', '/Sessions/Logout'),
      }
    })
    await context.close()
    return outcome
  }
  try {
    arrived.length = 0
    expect(await tryAll(false)).toEqual({ rename: 'refused', policy: 'refused', message: 'refused', read: 'sent', signIn: 'sent', signOut: 'sent' })
    expect(arrived.filter((r) => r.startsWith('POST') && !/Authenticate|Logout/.test(r))).toEqual([])
    expect(await tryAll(true)).toEqual({ rename: 'sent', policy: 'sent', message: 'sent', read: 'sent', signIn: 'sent', signOut: 'sent' })
  } finally {
    await browser.close()
  }
})
