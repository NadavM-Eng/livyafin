#!/usr/bin/env node
// Android TV emulator management for reference screenshots.
// Usage: node tools/refshots/emulator.mjs <create|start|stop|install|status> [--download-image] [--wipe]
// Always headless and silent (-no-window -no-audio): the development machine is in use.
import {
  AVD_HOME, AVD_NAME, EMULATOR, IMAGE, OUT, PKG, SDK,
  adb, booted, env, fs, path, run, running, sdkCmdlineTool, sh, spawn, startEmulator, stopEmulator,
} from './common.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest);

function log(...a) { console.log('[emulator]', ...a); }

function apkPath() {
  const dir = path.join(OUT, 'apk');
  return ['Wholphin-x86_64.apk', 'Wholphin.apk'].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
}

function accelCheck() {
  const r = run(EMULATOR, ['-accel-check']);
  return { ok: /usable|available/i.test(r.stdout + r.stderr) && r.status === 0, text: (r.stdout + r.stderr).trim() };
}

async function create() {
  const acc = accelCheck();
  log('accel:', acc.text.replace(/\s+/g, ' '));
  if (!acc.ok) { console.error('Hardware acceleration unavailable; refusing to continue (enable Windows Hypervisor Platform).'); process.exit(2); }
  fs.mkdirSync(AVD_HOME, { recursive: true });
  if (!fs.existsSync(path.join(SDK, ...IMAGE.split(';')))) {
    // a download needs the owner's yes first, so it never starts without the flag
    if (!flags.has('--download-image')) {
      console.error(`System image ${IMAGE} is not installed. Installing it downloads about 1.5 GB (about 8.5 GB on disk). Ask the owner first, then run: node tools/refshots/emulator.mjs create --download-image`);
      process.exit(2);
    }
    log('installing', IMAGE, '(~1.5 GB download, ~8.5 GB on disk)');
    const sdkm = sdkCmdlineTool('sdkmanager');
    await new Promise((res) => {
      const r = spawn(`"${sdkm}"`, [`--sdk_root=${SDK}`, `"${IMAGE}"`], { shell: true, stdio: ['pipe', 'inherit', 'inherit'], env: env() });
      r.stdin.write('y\ny\ny\ny\n'); r.stdin.end();
      r.on('exit', res);
    });
  }
  const avdm = sdkCmdlineTool('avdmanager');
  if (!fs.existsSync(path.join(AVD_HOME, AVD_NAME + '.avd'))) {
    const r = run(avdm, ['create', 'avd', '-n', AVD_NAME, '-k', IMAGE, '-d', 'tv_1080p', '--force'], { input: 'no\n' });
    log((r.stdout + r.stderr).trim());
  }
  const cfgPath = path.join(AVD_HOME, AVD_NAME + '.avd', 'config.ini');
  let cfg = fs.readFileSync(cfgPath, 'utf8');
  const set = (k, v) => {
    const re = new RegExp('^' + k.replace(/\./g, '\\.') + '\\s*=.*$', 'm');
    cfg = re.test(cfg) ? cfg.replace(re, `${k}=${v}`) : cfg.trimEnd() + `\n${k}=${v}\n`;
  };
  // 1920x1080 @ 320dpi => 960x540dp (the standard TV layout canvas)
  set('hw.lcd.width', 1920); set('hw.lcd.height', 1080); set('hw.lcd.density', 320);
  set('hw.ramSize', 2048); set('vm.heapSize', 384);
  set('disk.dataPartition.size', '4G');
  set('hw.gpu.enabled', 'yes'); set('hw.gpu.mode', 'swiftshader_indirect');
  set('hw.keyboard', 'yes'); set('showDeviceFrame', 'no');
  set('hw.audioInput', 'no'); set('hw.audioOutput', 'no');
  fs.writeFileSync(cfgPath, cfg);
  log('AVD ready at', path.join(AVD_HOME, AVD_NAME + '.avd'));
}

async function start() {
  if (booted()) { log('already running'); return; }
  // a first boot can take several minutes
  const seconds = await startEmulator({
    avd: AVD_NAME,
    logFile: path.join(OUT, 'emulator.log'),
    args: flags.has('--wipe') ? ['-wipe-data'] : [],
    bootMinutes: 15,
    log,
  });
  // disable animations (stable screenshots) and keep the screen on
  for (const k of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) sh(`settings put global ${k} 0`);
  sh('settings put system screen_off_timeout 2147483647');
  sh('svc power stayon true');
  log('booted in', seconds, 's;', sh('wm size').replace(/\n/g, ' '), sh('wm density').replace(/\n/g, ' '));
}

const stop = () => stopEmulator({ avdDir: path.join(AVD_HOME, AVD_NAME + '.avd'), log });

function install() {
  const apk = apkPath();
  if (!apk) { console.error('No APK in refshots/out/apk. Run: gh release download -R damontecres/Wholphin --pattern "Wholphin-x86_64.apk" -D refshots/out/apk'); process.exit(1); }
  log(adb(['install', '-r', '-g', apk], { timeout: 5 * 60_000 }).trim());
}

function status() {
  const acc = accelCheck();
  const out = {
    accel: acc.ok, avdHome: AVD_HOME, avdExists: fs.existsSync(path.join(AVD_HOME, AVD_NAME + '.avd')),
    imageInstalled: fs.existsSync(path.join(SDK, ...IMAGE.split(';'))), apk: apkPath() || null,
    running: running(), booted: booted(),
  };
  if (out.booted) {
    out.size = sh('wm size'); out.density = sh('wm density');
    out.wholphinInstalled = /package:/.test(sh(`pm list packages ${PKG}`));
    out.version = (sh(`dumpsys package ${PKG} | grep versionName`, { allowFail: true }).match(/versionName=(\S+)/) || [])[1] || null;
  }
  console.log(JSON.stringify(out, null, 2));
}

const table = { create, start, stop, install, status };
if (!table[cmd]) { console.error('usage: emulator.mjs <create|start|stop|install|status> [--download-image] [--wipe]'); process.exit(1); }
await table[cmd]();
