// Shared paths/helpers for the reference-screenshot tooling (plain Node ESM, no deps); the SDK and adb come from tools/android/sdk.mjs.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emulatorDevice } from '../android/sdk.mjs';

export { ADB, EMULATOR, SDK, sdkCmdlineTool, sleep } from '../android/sdk.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT = path.join(ROOT, 'refshots', 'out');
export const AVD_NAME = 'wholphin_tv';
export const AVD_HOME = path.join(OUT, 'avd');
export const IMAGE = 'system-images;android-36;android-tv;x86_64';
export const PKG = 'com.github.damontecres.wholphin';
export const EMU_PORT = 5570; // console port; adb serial is emulator-5570

export const { env, run, adb, sh, running, booted, startEmulator, stopEmulator } = emulatorDevice({ port: EMU_PORT, avdHome: AVD_HOME });
export { spawn, fs, path };
