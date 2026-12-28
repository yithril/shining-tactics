import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const outDir = path.join(rootDir, 'dist-itch');
const outZip = path.join(outDir, 'shining-tactics-itch.zip');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.log('dist/ not found — running scripts/build-game.mjs first...');
  const build = spawnSync(process.execPath, [path.join(rootDir, 'scripts', 'build-game.mjs')], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(outZip)) fs.unlinkSync(outZip);

if (process.platform === 'win32') {
  const res = spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${path.join(distDir, '*')}' -DestinationPath '${outZip}' -Force`,
    ],
    { cwd: rootDir, stdio: 'inherit' },
  );
  if (res.status !== 0) process.exit(res.status ?? 1);
} else {
  const res = spawnSync('zip', ['-r', outZip, '.'], { cwd: distDir, stdio: 'inherit' });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

const kb = Math.round(fs.statSync(outZip).size / 1024);
console.log(`Created itch.io archive: dist-itch/shining-tactics-itch.zip (${kb} KB)`);
