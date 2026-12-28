import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const rootDir = process.cwd();
const readList = (relPath) => {
  const full = path.join(rootDir, relPath);
  return fs.existsSync(full) ? JSON.parse(fs.readFileSync(full, 'utf8')) : [];
};

// Loads the game's own checks, so there is only one set of rules to keep up to date.
const server = await createServer({
  configFile: false,
  root: rootDir,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});

let failed = false;
try {
  const { checkProject } = await server.ssrLoadModule('/src/engine/projectCheck.ts');
  const report = checkProject(
    readList('public/assets/approved/manifest.json'),
    readList('public/assets/approved/audio/manifest.json'),
  );
  for (const file of report.files) {
    const rel = `public/${file.replace(/^\/+/, '')}`;
    if (!fs.existsSync(path.join(rootDir, rel))) report.errors.push(`Missing file: ${rel}`);
  }
  for (const note of report.notes) console.log(`Note: ${note}`);
  if (report.errors.length > 0) {
    failed = true;
    console.error('Data validation FAILED:');
    for (const err of report.errors) console.error(`  - ${err}`);
  } else {
    console.log(`Validation OK: ${report.summary}.`);
  }
} catch (err) {
  failed = true;
  console.error('Data validation FAILED:');
  console.error(`  - ${err instanceof Error ? err.message : String(err)}`);
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
