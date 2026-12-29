import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const tscBin = path.join(rootDir, 'node_modules', 'typescript', 'bin', 'tsc');
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');

function runNode(scriptPath, args = [], extraEnv = {}) {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function readLocalSecretForLeakScan() {
  const envPath = path.join(rootDir, '.env.local');
  if (!fs.existsSync(envPath)) return null;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('PIXELLAB_API_KEY=')) {
      const value = line.slice('PIXELLAB_API_KEY='.length).trim().replace(/^['"]|['"]$/g, '');
      return value.length >= 8 ? value : null;
    }
  }
  return null;
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

console.log('1/4 Validating game data, assets, and dialogue limits...');
runNode(path.join(rootDir, 'scripts', 'validate-data.mjs'));

console.log('2/4 Type-checking with tsc --noEmit...');
runNode(tscBin, ['--noEmit']);

console.log('3/4 Building player-only production bundle (VITE_BUILD_TARGET=game)...');
runNode(viteBin, ['build'], { VITE_BUILD_TARGET: 'game' });

console.log('4/4 Stripping staging files and running secret/editor leak scan...');
const stagingDir = path.join(distDir, 'assets', 'staging');
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}

// The design spreadsheet and the portraits as they came: work material, and full of surprises.
for (const work of ['portraits_to_process', 'assets_to_stage']) fs.rmSync(path.join(distDir, 'assets', work), { recursive: true, force: true });

// Sounds that were tried and replaced stay in the project, not in the game.
const chosenSounds = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(rootDir, 'src/data/game_settings.json'), 'utf8')).sounds ?? {}).map((f) => path.basename(f)));
for (const file of walkFiles(path.join(distDir, 'assets/approved/audio/sfx/own'))) if (!chosenSounds.has(path.basename(file))) fs.rmSync(file);

// Portraits are kept at full size in the project, but players see them small.
const PORTRAIT_WIDTH = 384;
for (const file of walkFiles(path.join(distDir, 'assets', 'approved', 'portraits'))) {
  if (path.extname(file).toLowerCase() !== '.png') continue;
  const original = fs.readFileSync(file);
  if ((await sharp(original).metadata()).width <= PORTRAIT_WIDTH) continue;
  fs.writeFileSync(file, await sharp(original).resize({ width: PORTRAIT_WIDTH }).png({ compressionLevel: 9 }).toBuffer());
}

const forbiddenTokens = [
  'PIXELLAB_API_KEY',
  '/api/pixellab',
  '/api/workbench',
  'assets/staging',
  'portraits_to_process',
  'wb-rail',
  'Make art',
];
const localKeyValue = readLocalSecretForLeakScan();
const scannableExts = new Set(['.html', '.js', '.css', '.json', '.mjs']);

const allDistFiles = walkFiles(distDir);
const leaks = [];
let totalBytes = 0;

for (const full of allDistFiles) {
  const stat = fs.statSync(full);
  totalBytes += stat.size;
  const rel = path.relative(distDir, full);
  if (!scannableExts.has(path.extname(full).toLowerCase())) continue;
  const text = fs.readFileSync(full, 'utf8');
  for (const token of forbiddenTokens) {
    if (text.includes(token)) {
      leaks.push(`Forbidden token "${token}" found in dist/${rel}`);
    }
  }
  if (localKeyValue && text.includes(localKeyValue)) {
    leaks.push(`Local secret value leak detected in dist/${rel}`);
  }
}

if (leaks.length > 0) {
  console.error('Production bundle safety check FAILED:');
  for (const l of leaks) console.error(`  - ${l}`);
  process.exit(1);
}

const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);
console.log(
  `Production game build PASSED: ${allDistFiles.length} files (${totalMb} MB) in dist/, staging stripped, zero secrets or Workbench code found.`,
);
