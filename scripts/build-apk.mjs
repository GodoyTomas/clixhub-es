import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const root = process.cwd();
const androidDir = path.join(root, 'android');
const isWin = process.platform === 'win32';
const defaultSdk = isWin
  ? path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk')
  : path.join(process.env.HOME || '', 'Android', 'Sdk');
const sdkRoot = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || defaultSdk;

if (sdkRoot && fs.existsSync(sdkRoot)) {
  const escaped = sdkRoot.replace(/\\/g, '\\\\');
  fs.writeFileSync(path.join(androidDir, 'local.properties'), `sdk.dir=${escaped}\n`, 'utf-8');
}

const gradleCmd = isWin ? 'gradlew.bat assembleDebug' : './gradlew assembleDebug';
execSync(gradleCmd, {
  cwd: androidDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    ANDROID_HOME: sdkRoot,
    ANDROID_SDK_ROOT: sdkRoot,
  },
});

const srcApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const outDir = path.join(root, 'dist-apk');
fs.mkdirSync(outDir, { recursive: true });
const destApk = path.join(outDir, 'ClixHub-ES.apk');
fs.copyFileSync(srcApk, destApk);

const sizeMb = (fs.statSync(destApk).size / (1024 * 1024)).toFixed(2);
console.log(`\n[apk] Generado correctamente: ${destApk} (${sizeMb} MB)`);
