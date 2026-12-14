// Shared paths and adb helpers for driving Chrome on the headless Android phone emulator (plain Node ESM, no deps).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { emulatorDevice } from './sdk.mjs'

export { ADB, EMULATOR, SDK, sleep } from './sdk.mjs'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
/** Everything this tooling writes (AVD, logs, pictures) lives here; `shots/out/` is git-ignored. */
export const OUT = path.join(ROOT, 'shots', 'out', 'android')
export const AVD_HOME = path.join(OUT, 'avd')
export const AVD_NAME = 'wholphin_phone'
/** Google APIs + Play image: it ships a current Chrome (an AOSP image has only an old WebView browser). */
export const IMAGE = 'system-images;android-37.2-beta3;google_apis_playstore_ps16k;x86_64'
export const EMU_PORT = 5584 // console port; the adb serial is emulator-5584
export const SERIAL = `emulator-${EMU_PORT}`
/** Host port forwarded to Chrome's DevTools socket on the device. */
export const CDP_PORT = 9333
export const CHROME = 'com.android.chrome'

export const { env, adb, sh, running, booted, startEmulator, stopEmulator } = emulatorDevice({ port: EMU_PORT, avdHome: AVD_HOME })

/** Saves a PNG of the device screen to shots/out/android/<name>.png and returns the path. */
export function screencap(name) {
  const file = path.join(OUT, name.endsWith('.png') ? name : name + '.png')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, adb(['exec-out', 'screencap', '-p'], { binary: true }))
  return file
}

/** Opens an address in Chrome (a new tab or the current one, as Chrome decides for a VIEW intent). */
export function openUrl(url) {
  sh(`am start -a android.intent.action.VIEW -n ${CHROME}/com.google.android.apps.chrome.Main -d '${url}'`)
}

/** Forwards CDP_PORT on the host to Chrome's DevTools socket and maps the app ports so `localhost` works on the device. */
export function forwardPorts(ports = [5173, 8097]) {
  adb(['forward', `tcp:${CDP_PORT}`, 'localabstract:chrome_devtools_remote'])
  for (const p of ports) adb(['reverse', `tcp:${p}`, `tcp:${p}`])
}
