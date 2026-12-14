#!/usr/bin/env node
// Runs phone scenario scripts on the hidden, muted phone emulator: starts the emulator and a dev server of its own, gives Chrome a clean start, runs each script, then stops both.
//
//   node tools/heavy-lock.mjs run "android: <what>" -- node tools/android/session.mjs <scenario.mjs> [...]
//
// A scenario drives the phone with tools/android/phone.mjs and reads the app's address from ANDROID_APP_URL. The dev
// server gets its own port (ANDROID_SESSION_PORT, default 5612) and Vite cache, so another agent's server on 5173 is
// left alone. Needs ANDROID_HOME (or ANDROID_SDK_ROOT).
import { execFileSync, spawn } from 'node:child_process'
import path from 'node:path'
import { CHROME, ROOT, adb, sh, sleep } from './common.mjs'

const PORT = process.env.ANDROID_SESSION_PORT ?? '5612'
const APP = `http://localhost:${PORT}`
const win = process.platform === 'win32'
const node = (args, timeout) => execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', timeout, env: { ...process.env, ANDROID_APP_URL: APP } })
const emulator = (cmd, timeout) => node([path.join(ROOT, 'tools', 'android', 'emulator.mjs'), cmd], timeout)

let vite
try {
  emulator('start', 5 * 60_000)
  // the machine is in use: the emulator runs below normal priority
  if (win) {
    try {
      execFileSync('powershell', ['-NoProfile', '-Command', "Get-Process | ? { $_.ProcessName -match 'qemu|emulator' } | % { $_.PriorityClass = 'BelowNormal' }"], { stdio: 'ignore', windowsHide: true })
    } catch { /* priority is a courtesy */ }
  }
  vite = spawn(win ? 'cmd.exe' : 'sh', [win ? '/c' : '-c', `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`], {
    cwd: ROOT,
    env: { ...process.env, WW_VITE_CACHE: `node_modules/.vite-${PORT}` },
    stdio: 'ignore',
    windowsHide: true,
  })
  for (let i = 0; i < 120; i++) {
    await sleep(500)
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) break
    } catch { /* not up yet */ }
  }
  adb(['reverse', `tcp:${PORT}`, `tcp:${PORT}`])
  console.log('[session] dev server on', PORT)
  // one Chrome tab only: old tabs pile up over many runs, and the tab on screen stops being the one DevTools drives
  sh(`pm clear ${CHROME}`)
  sh(`am set-debug-app --persistent ${CHROME}`)
  for (const scenario of process.argv.slice(2)) {
    try {
      node([scenario], 15 * 60_000)
    } catch (e) {
      console.log('[session] scenario failed', scenario, String(e.message).slice(0, 200))
    }
  }
} finally {
  if (vite) {
    try {
      if (win) execFileSync('taskkill', ['/pid', String(vite.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true })
      else vite.kill()
    } catch { /* already gone */ }
  }
  try {
    emulator('stop', 2 * 60_000)
  } catch (e) {
    console.log('[session] stop failed', e.message)
  }
}
