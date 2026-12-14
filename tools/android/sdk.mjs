// The Android SDK for both emulator toolkits (the phone in tools/android, the TV in tools/refshots): where it is, its tools, and adb against one emulator.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

// The SDK comes only from the standard environment variables (no machine path in the repository).
function sdkRoot() {
  const dir = (process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '').trim()
  if (!dir || !fs.existsSync(dir)) {
    console.error('Set ANDROID_HOME (or ANDROID_SDK_ROOT) to the Android SDK folder (cmdline-tools, emulator, platform-tools), then run the command again.')
    process.exit(1)
  }
  return dir
}
export const SDK = sdkRoot()
const EXT = process.platform === 'win32' ? '.exe' : ''
export const ADB = path.join(SDK, 'platform-tools', 'adb' + EXT)
export const EMULATOR = path.join(SDK, 'emulator', 'emulator' + EXT)

/** A tool of the newest installed cmdline-tools (sdkmanager, avdmanager). */
export function sdkCmdlineTool(name) {
  const dir = path.join(SDK, 'cmdline-tools')
  for (const v of fs.readdirSync(dir).sort().reverse()) {
    const p = path.join(dir, v, 'bin', name + (process.platform === 'win32' ? '.bat' : ''))
    if (fs.existsSync(p)) return p
  }
  throw new Error(`cmdline-tools/${name} not found under ${dir}`)
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** The helpers for one emulator: `port` is its console port (adb serial emulator-<port>), `avdHome` the folder of its virtual device. */
export function emulatorDevice({ port, avdHome }) {
  const serial = `emulator-${port}`
  const env = () => ({ ...process.env, ANDROID_SDK_ROOT: SDK, ANDROID_HOME: SDK, ANDROID_AVD_HOME: avdHome })

  /** Runs an SDK program and returns the spawnSync result (utf8, or Buffers with { binary: true }). */
  function run(cmd, args, { binary, ...opts } = {}) {
    const shell = /\.bat$/i.test(cmd) // .bat files need a shell on Windows
    const q = (a) => (/[\s;]/.test(a) ? `"${a}"` : a)
    return spawnSync(shell ? q(cmd) : cmd, shell ? args.map(q) : args, {
      encoding: binary ? 'buffer' : 'utf8',
      env: env(),
      shell,
      maxBuffer: 256 * 1024 * 1024,
      windowsHide: true,
      ...opts,
    })
  }

  /** Runs adb against this emulator and returns stdout; throws when adb fails, unless { allowFail: true }. */
  function adb(args, { binary, allowFail, timeout = 60_000 } = {}) {
    const r = run(ADB, ['-s', serial, ...args], { binary, timeout })
    if (r.status !== 0 && !allowFail) {
      throw new Error(`adb ${args.join(' ')} failed: ${String(r.stderr || '') || r.error || r.status}`)
    }
    return r.stdout
  }

  /** A shell command on the device; its output without carriage returns and outer spaces. */
  const sh = (cmd, opts) => String(adb(['shell', cmd], opts) ?? '').replace(/\r/g, '').trim()

  const running = () => new RegExp(serial + '\\s+device').test(run(ADB, ['devices']).stdout || '')
  const booted = () => running() && sh('getprop sys.boot_completed', { allowFail: true }) === '1'

  /**
   * Starts the virtual device `avd` with no window and no sound, waits until it has booted, and returns the seconds it
   * took. The emulator's output goes to `logFile`; `args` are this device's own extra flags.
   */
  async function startEmulator({ avd, logFile, args = [], bootMinutes = 10, log = console.log }) {
    const all = [
      '-avd', avd, '-port', String(port),
      '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-no-metrics',
      '-memory', '2048', '-gpu', 'swiftshader_indirect',
      // without this the emulator backs the guest RAM with a 2-4 GB file under snapshots/ even with -no-snapshot
      '-feature', '-QuickbootFileBacked',
      ...args,
    ]
    fs.mkdirSync(path.dirname(logFile), { recursive: true })
    const out = fs.openSync(logFile, 'a')
    const child = spawn(EMULATOR, all, { detached: true, stdio: ['ignore', out, out], env: env(), windowsHide: true })
    child.unref()
    log('launched pid', child.pid, '- waiting for boot')
    const t0 = Date.now()
    while (Date.now() - t0 < bootMinutes * 60_000 && !booted()) await sleep(4000)
    if (!booted()) {
      console.error('boot timeout; see', logFile)
      process.exit(1)
    }
    await sleep(4000)
    return Math.round((Date.now() - t0) / 1000)
  }

  /** Stops the emulator and its port mappings, then removes the RAM file an older start may have left in `avdDir`/snapshots. */
  async function stopEmulator({ avdDir, log = console.log }) {
    if (!running()) {
      log('not running')
      return
    }
    adb(['forward', '--remove-all'], { allowFail: true })
    adb(['reverse', '--remove-all'], { allowFail: true })
    adb(['emu', 'kill'], { allowFail: true })
    for (let i = 0; i < 30 && running(); i++) await sleep(1000)
    log(running() ? 'still running (kill sent)' : 'stopped')
    if (!running()) fs.rmSync(path.join(avdDir, 'snapshots'), { recursive: true, force: true })
  }

  return { serial, env, run, adb, sh, running, booted, startEmulator, stopEmulator }
}
