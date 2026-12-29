import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config';

/** A second Workbench that never reloads by itself, so drawing heroes is not cut off while code changes. */
export default defineConfig((env) =>
  mergeConfig(typeof base === 'function' ? (base as (e: typeof env) => object)(env) : base, {
    cacheDir: 'node_modules/.vite-art',
    server: { port: 5174, strictPort: true, hmr: false },
  }),
);
