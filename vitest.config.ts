import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * The rules are tested on a small fixed cast in src/testData, so changing the real heroes,
 * skills or items never breaks them. src/engine/sheet.test.ts checks the real ones.
 */
export default defineConfig({
  define: { __BUILD_TARGET__: JSON.stringify('workbench') },
  plugins: [{
    name: 'fixed-test-data',
    enforce: 'pre',
    resolveId(source, importer) {
      const name = /^\.\/([\w-]+\.json)$/.exec(source)?.[1];
      if (!name || !importer?.replace(/\\/g, '/').endsWith('src/data/index.ts')) return null;
      const file = path.resolve('src/testData', name);
      return fs.existsSync(file) ? file : null;
    },
  }],
});
