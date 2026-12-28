import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const root = process.cwd();
const tmpDir = path.join(root, '.mobile-export-stash');
const routesToStash = [
  { from: path.join(root, 'src', 'app', 'api'), to: path.join(tmpDir, 'api') },
  { from: path.join(root, 'src', 'app', 'units'), to: path.join(tmpDir, 'units') },
];

function ensureCleanTmp() {
  if (fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function stashServerRoutes() {
  ensureCleanTmp();
  fs.mkdirSync(tmpDir, { recursive: true });
  for (const r of routesToStash) {
    if (fs.existsSync(r.from)) {
      fs.renameSync(r.from, r.to);
    }
  }
}

let restored = false;
function restoreServerRoutes() {
  if (restored) return;
  restored = true;
  for (const r of routesToStash) {
    if (fs.existsSync(r.to)) {
      if (!fs.existsSync(r.from)) {
        fs.renameSync(r.to, r.from);
      }
    }
  }
  ensureCleanTmp();
}

// Recover if a previous build crashed before restoring
if (fs.existsSync(tmpDir)) {
  restoreServerRoutes();
  restored = false;
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    restoreServerRoutes();
    process.exit(130);
  });
}

let failed = false;
try {
  console.log('[build:mobile] Preparando exportación estática 100% independiente para APK...');
  const outDir = path.join(root, 'out');
  if (fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }

  stashServerRoutes();

  execSync('npx next build', {
    stdio: 'inherit',
    env: {
      ...process.env,
      BUILD_TARGET: 'capacitor',
      NEXT_PUBLIC_MOBILE_BUILD: '1',
    },
  });

  if (!fs.existsSync(path.join(outDir, 'index.html'))) {
    throw new Error('No se generó out/index.html');
  }
  console.log('[build:mobile] Exportación estática lista en ./out');
} catch (err) {
  failed = true;
  console.error('[build:mobile] Error en la compilación móvil:', err);
} finally {
  restoreServerRoutes();
  const tsconfigPath = path.join(root, 'tsconfig.json');
  if (fs.existsSync(tsconfigPath)) {
    const txt = fs.readFileSync(tsconfigPath, 'utf-8');
    if (txt.includes('out/types/**/*.ts')) {
      const cleaned = txt.replace(/,\s*"out\/types\/\*\*\/\*\.ts"/g, '');
      fs.writeFileSync(tsconfigPath, cleaned, 'utf-8');
    }
  }
}

if (failed) {
  process.exit(1);
}
