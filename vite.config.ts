import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';

const ALLOWED_DATA_FILES: Record<string, string> = {
  disciplines: 'src/data/disciplines.json',
  comboTitles: 'src/data/combo-titles.json',
  skills: 'src/data/skills.json',
  tiles: 'src/data/tiles.json',
  characters: 'src/data/characters.json',
  items: 'src/data/items.json',
  campaign: 'src/data/campaign.json',
  worldMap: 'src/data/world_map.json',
  cutsceneConfig: 'src/data/cutscene.json',
  aiProfiles: 'src/data/ai_profiles.json',
  townMaps: 'src/data/town_maps.json',
  storyFlags: 'src/data/story_flags.json',
  storyLinks: 'src/data/story_links.json',
  gameStyle: 'src/data/game_style.json',
  settings: 'src/data/game_settings.json',
  stamps: 'src/data/stamps.json',
};

const VALID_ASSET_CATEGORIES = new Set(['characters', 'items', 'tiles', 'portraits', 'props', 'scenes']);
const VALID_AUDIO_EXTS = new Set(['mp3', 'ogg', 'wav', 'm4a']);

function readAudioManifest(rootDir: string): Array<Record<string, unknown>> {
  const audioDir = path.join(rootDir, 'public', 'assets', 'approved', 'audio');
  const manifestPath = path.join(audioDir, 'manifest.json');
  fs.mkdirSync(audioDir, { recursive: true });
  if (!fs.existsSync(manifestPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as Array<Record<string, unknown>>) : [];
  } catch {
    return [];
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function sanitizeId(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function readAssetsState(rootDir: string) {
  const stagingDir = path.join(rootDir, 'public', 'assets', 'staging');
  const approvedDir = path.join(rootDir, 'public', 'assets', 'approved');
  const manifestPath = path.join(approvedDir, 'manifest.json');
  fs.mkdirSync(stagingDir, { recursive: true });
  fs.mkdirSync(approvedDir, { recursive: true });

  const staging: Array<Record<string, unknown>> = [];
  for (const cat of VALID_ASSET_CATEGORIES) {
    const catDir = path.join(stagingDir, cat);
    if (!fs.existsSync(catDir)) continue;
    for (const file of fs.readdirSync(catDir)) {
      if (!file.endsWith('.json')) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(catDir, file), 'utf8')) as Record<string, unknown>;
        staging.push(meta);
      } catch {
        // Ignore malformed staging metadata
      }
    }
  }

  let approved: Array<Record<string, unknown>> = [];
  if (fs.existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (Array.isArray(parsed)) approved = parsed as Array<Record<string, unknown>>;
    } catch {
      approved = [];
    }
  }

  return { staging, approved };
}

function workbenchApiPlugin(): Plugin {
  return {
    name: 'workbench-local-api',
    apply: 'serve',
    // The Workbench writes these files itself and already holds the new values,
    // so don't reload the page (and lose your place) when they change.
    hotUpdate({ file }) {
      if (file.replace(/\\/g, '/').includes('/src/data/') && file.endsWith('.json')) return [];
    },
    configureServer(server) {
      const rootDir = process.cwd();

      server.middlewares.use('/api/workbench/save-data', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const payload = await readJsonBody(req);
          const written: string[] = [];
          for (const [key, relPath] of Object.entries(ALLOWED_DATA_FILES)) {
            if (payload[key] === undefined) continue;
            const fullPath = path.join(rootDir, relPath);
            fs.mkdirSync(path.dirname(fullPath), { recursive: true });
            fs.writeFileSync(fullPath, JSON.stringify(payload[key], null, 2) + '\n', 'utf8');
            written.push(relPath);
          }
          // One file per battle map, so new maps survive a reload and deleted ones stay deleted.
          const maps = Array.isArray(payload.battleMaps) ? (payload.battleMaps as Array<{ id?: unknown }>) : [];
          if (maps.length > 0) {
            const mapsDir = path.join(rootDir, 'src', 'data', 'maps');
            fs.mkdirSync(mapsDir, { recursive: true });
            const keep = new Set<string>();
            for (const map of maps) {
              const id = sanitizeId(map.id);
              if (!id) continue;
              keep.add(`${id}.json`);
              fs.writeFileSync(path.join(mapsDir, `${id}.json`), JSON.stringify(map, null, 2) + '\n', 'utf8');
              written.push(`src/data/maps/${id}.json`);
            }
            for (const file of fs.readdirSync(mapsDir)) {
              if (file.endsWith('.json') && !keep.has(file)) fs.unlinkSync(path.join(mapsDir, file));
            }
          }
          res.end(JSON.stringify({ ok: true, written }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/assets/stage', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const category = String(body.category ?? 'characters');
          if (!VALID_ASSET_CATEGORIES.has(category)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid category' }));
            return;
          }
          const id = sanitizeId(body.id) || `asset_${Date.now()}`;
          const rawB64 = String(body.base64 ?? '').replace(/^data:image\/\w+;base64,/, '');
          if (!rawB64) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing image base64' }));
            return;
          }
          const stageCatDir = path.join(rootDir, 'public', 'assets', 'staging', category);
          fs.mkdirSync(stageCatDir, { recursive: true });
          const pngName = `${id}.png`;
          fs.writeFileSync(path.join(stageCatDir, pngName), Buffer.from(rawB64, 'base64'));
          const meta = {
            id,
            category,
            file: `/assets/staging/${category}/${pngName}`,
            width: Number(body.width ?? 64),
            height: Number(body.height ?? 64),
            prompt: String(body.prompt ?? ''),
            createdAt: new Date().toISOString(),
            ...(body.styleVersion !== undefined ? { styleVersion: Math.max(0, Math.round(Number(body.styleVersion) || 0)) } : {}),
          };
          fs.writeFileSync(path.join(stageCatDir, `${id}.json`), JSON.stringify(meta, null, 2));
          res.end(JSON.stringify({ ok: true, staged: meta, ...readAssetsState(rootDir) }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/assets/promote', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const category = String(body.category ?? 'characters');
          const id = sanitizeId(body.id);
          const targetId = sanitizeId(body.targetId ?? id) || id;
          if (!VALID_ASSET_CATEGORIES.has(category) || !id) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid category or asset ID' }));
            return;
          }
          const stagePng = path.join(rootDir, 'public', 'assets', 'staging', category, `${id}.png`);
          const stageJson = path.join(rootDir, 'public', 'assets', 'staging', category, `${id}.json`);
          if (!fs.existsSync(stagePng) || !fs.existsSync(stageJson)) {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Staged asset not found' }));
            return;
          }
          const meta = JSON.parse(fs.readFileSync(stageJson, 'utf8')) as Record<string, unknown>;
          const approvedCatDir = path.join(rootDir, 'public', 'assets', 'approved', category);
          fs.mkdirSync(approvedCatDir, { recursive: true });
          const destPng = path.join(approvedCatDir, `${targetId}.png`);
          fs.copyFileSync(stagePng, destPng);
          fs.unlinkSync(stagePng);
          fs.unlinkSync(stageJson);

          const manifestPath = path.join(rootDir, 'public', 'assets', 'approved', 'manifest.json');
          const current = readAssetsState(rootDir).approved.filter((a) => a.id !== targetId);
          const entry = {
            id: targetId,
            category,
            file: `/assets/approved/${category}/${targetId}.png`,
            width: Number(meta.width ?? 64),
            height: Number(meta.height ?? 64),
            prompt: String(meta.prompt ?? ''),
            createdAt: String(meta.createdAt ?? new Date().toISOString()),
            tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
            usageCount: Math.max(0, Number(meta.usageCount ?? 0) || 0),
            ...(meta.styleVersion !== undefined ? { styleVersion: Number(meta.styleVersion) || 0 } : {}),
          };
          current.push(entry);
          fs.writeFileSync(manifestPath, JSON.stringify(current, null, 2) + '\n', 'utf8');
          res.end(JSON.stringify({ ok: true, entry, ...readAssetsState(rootDir) }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/assets/demote', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const id = sanitizeId(body.id);
          if (!id) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing asset ID' }));
            return;
          }
          const manifestPath = path.join(rootDir, 'public', 'assets', 'approved', 'manifest.json');
          const approved = readAssetsState(rootDir).approved;
          const match = approved.find((a) => a.id === id);
          if (!match) {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Approved asset not found' }));
            return;
          }
          const category = String(match.category ?? 'tiles');
          const approvedPng = path.join(rootDir, 'public', 'assets', 'approved', category, `${id}.png`);
          const stageCatDir = path.join(rootDir, 'public', 'assets', 'staging', category);
          fs.mkdirSync(stageCatDir, { recursive: true });
          if (fs.existsSync(approvedPng)) {
            fs.copyFileSync(approvedPng, path.join(stageCatDir, `${id}.png`));
            fs.unlinkSync(approvedPng);
          }
          const stagedMeta = {
            ...match,
            file: `/assets/staging/${category}/${id}.png`,
            createdAt: new Date().toISOString(),
          };
          fs.writeFileSync(path.join(stageCatDir, `${id}.json`), JSON.stringify(stagedMeta, null, 2));
          const remaining = approved.filter((a) => a.id !== id);
          fs.writeFileSync(manifestPath, JSON.stringify(remaining, null, 2) + '\n', 'utf8');
          res.end(JSON.stringify({ ok: true, staged: stagedMeta, ...readAssetsState(rootDir) }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/assets/update', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const id = sanitizeId(body.id);
          if (!id) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing asset ID' }));
            return;
          }
          const manifestPath = path.join(rootDir, 'public', 'assets', 'approved', 'manifest.json');
          const approved = readAssetsState(rootDir).approved;
          let found: Record<string, unknown> | null = null;
          const next = approved.map((a) => {
            if (a.id !== id) return a;
            const tags = Array.isArray(body.tags)
              ? body.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
              : a.tags;
            const usageCount = body.incrementUsage
              ? (Number(a.usageCount ?? 0) || 0) + 1
              : body.usageCount !== undefined
                ? Math.max(0, Number(body.usageCount) || 0)
                : a.usageCount;
            found = {
              ...a,
              ...(tags !== undefined ? { tags } : {}),
              ...(usageCount !== undefined ? { usageCount } : {}),
            };
            return found;
          });
          if (!found) {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Approved asset not found' }));
            return;
          }
          fs.writeFileSync(manifestPath, JSON.stringify(next, null, 2) + '\n', 'utf8');
          res.end(JSON.stringify({ ok: true, entry: found, ...readAssetsState(rootDir) }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/assets/discard', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const category = String(body.category ?? 'characters');
          const id = sanitizeId(body.id);
          if (!VALID_ASSET_CATEGORIES.has(category) || !id) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Invalid category or asset ID' }));
            return;
          }
          const stagePng = path.join(rootDir, 'public', 'assets', 'staging', category, `${id}.png`);
          const stageJson = path.join(rootDir, 'public', 'assets', 'staging', category, `${id}.json`);
          if (fs.existsSync(stagePng)) fs.unlinkSync(stagePng);
          if (fs.existsSync(stageJson)) fs.unlinkSync(stageJson);
          res.end(JSON.stringify({ ok: true, ...readAssetsState(rootDir) }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/assets', (req, res) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) return;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(readAssetsState(rootDir)));
      });

      server.middlewares.use('/api/workbench/audio/upload', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const id = sanitizeId(body.id || body.name) || `track_${Date.now()}`;
          const ext = String(body.ext ?? 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!VALID_AUDIO_EXTS.has(ext)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Allowed formats: mp3, ogg, wav, m4a' }));
            return;
          }
          const rawB64 = String(body.base64 ?? '').replace(/^data:[^;]+;base64,/, '');
          if (!rawB64) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing audio base64 payload' }));
            return;
          }
          const audioDir = path.join(rootDir, 'public', 'assets', 'approved', 'audio');
          fs.mkdirSync(audioDir, { recursive: true });
          const fileName = `${id}.${ext}`;
          fs.writeFileSync(path.join(audioDir, fileName), Buffer.from(rawB64, 'base64'));

          const manifestPath = path.join(audioDir, 'manifest.json');
          const current = readAudioManifest(rootDir).filter((t) => t.id !== id);
          const entry = {
            id,
            name: String(body.name ?? id),
            file: `/assets/approved/audio/${fileName}`,
            role: String(body.role ?? 'battle_default'),
            loopStartMs: Math.max(0, Number(body.loopStartMs ?? 0) || 0),
            loopEndMs: Math.max(0, Number(body.loopEndMs ?? 0) || 0),
            weight: Math.min(10, Math.max(1, Number(body.weight ?? 1) || 1)),
          };
          current.push(entry);
          fs.writeFileSync(manifestPath, JSON.stringify(current, null, 2) + '\n', 'utf8');
          res.end(JSON.stringify({ ok: true, entry, tracks: current }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/audio/update', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const id = sanitizeId(body.id);
          if (!id) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing track id' }));
            return;
          }
          const audioDir = path.join(rootDir, 'public', 'assets', 'approved', 'audio');
          const current = readAudioManifest(rootDir);
          let found = false;
          const next = current.map((t) => {
            if (t.id !== id) return t;
            found = true;
            return {
              ...t,
              ...(body.name !== undefined ? { name: String(body.name) } : {}),
              ...(body.role !== undefined ? { role: String(body.role) } : {}),
              ...(body.weight !== undefined ? { weight: Math.min(10, Math.max(1, Number(body.weight) || 1)) } : {}),
              ...(body.loopStartMs !== undefined ? { loopStartMs: Math.max(0, Number(body.loopStartMs) || 0) } : {}),
              ...(body.loopEndMs !== undefined ? { loopEndMs: Math.max(0, Number(body.loopEndMs) || 0) } : {}),
            };
          });
          if (!found) {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Track not found' }));
            return;
          }
          fs.writeFileSync(path.join(audioDir, 'manifest.json'), JSON.stringify(next, null, 2) + '\n', 'utf8');
          res.end(JSON.stringify({ ok: true, tracks: next }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      server.middlewares.use('/api/workbench/audio/delete', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const body = await readJsonBody(req);
          const id = sanitizeId(body.id);
          const audioDir = path.join(rootDir, 'public', 'assets', 'approved', 'audio');
          const current = readAudioManifest(rootDir);
          const match = current.find((t) => t.id === id);
          if (match && typeof match.file === 'string') {
            const diskFile = path.join(audioDir, path.basename(match.file));
            if (fs.existsSync(diskFile)) fs.unlinkSync(diskFile);
          }
          const next = current.filter((t) => t.id !== id);
          fs.writeFileSync(path.join(audioDir, 'manifest.json'), JSON.stringify(next, null, 2) + '\n', 'utf8');
          res.end(JSON.stringify({ ok: true, tracks: next }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });

      // Sound effects: tried ones wait in staging, kept ones move to the game.
      const soundFile = (raw: unknown) => {
        const name = path.basename(String(raw ?? ''));
        return /^[a-z0-9_]+\.(mp3|ogg|wav|m4a)$/.test(name) ? name : null;
      };
      const soundFolders = { tried: 'assets/staging/sfx', kept: 'assets/approved/audio/sfx/own' };
      server.middlewares.use('/api/workbench/sounds/', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        const answer = (code: number, body: unknown) => { res.statusCode = code; res.end(JSON.stringify(body)); };
        if (req.method !== 'POST') return answer(405, { error: 'Method not allowed' });
        try {
          const body = await readJsonBody(req);
          if (req.url === '/try') {
            const name = soundFile(body.name);
            if (!name) return answer(400, { error: 'Use an mp3, ogg, wav or m4a file.' });
            let bytes = Buffer.from(String(body.base64 ?? '').replace(/^data:[^;]*;base64,/, ''), 'base64');
            if (body.url) {
              // Fetched here without the key, because the browser may not read files from another site.
              const url = new URL(String(body.url));
              if (url.protocol !== 'https:') return answer(400, { error: 'That sound has no safe address.' });
              const got = await fetch(url);
              if (!got.ok) return answer(502, { error: `The sound could not be fetched (${got.status}).` });
              bytes = Buffer.from(await got.arrayBuffer());
            }
            if (!bytes.length) return answer(400, { error: 'The file is empty.' });
            fs.mkdirSync(path.join(rootDir, 'public', soundFolders.tried), { recursive: true });
            fs.writeFileSync(path.join(rootDir, 'public', soundFolders.tried, name), bytes);
            return answer(200, { ok: true, file: `/${soundFolders.tried}/${name}` });
          }
          if (req.url === '/keep') {
            const name = soundFile(body.file);
            const from = name && path.join(rootDir, 'public', soundFolders.tried, name);
            if (!from || !fs.existsSync(from)) return answer(404, { error: 'That sound is gone. Make it again.' });
            fs.mkdirSync(path.join(rootDir, 'public', soundFolders.kept), { recursive: true });
            fs.copyFileSync(from, path.join(rootDir, 'public', soundFolders.kept, name));
            return answer(200, { ok: true, file: `/${soundFolders.kept}/${name}` });
          }
          return answer(404, { error: 'Not found' });
        } catch (err) {
          return answer(500, { error: err instanceof Error ? err.message : String(err) });
        }
      });

      server.middlewares.use('/api/workbench/build-game', (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        execFile(
          process.execPath,
          [path.join(rootDir, 'scripts', 'build-game.mjs')],
          { cwd: rootDir, timeout: 120000 },
          (err, stdout, stderr) => {
            const output = `${stdout ?? ''}${stderr ?? ''}`.trim();
            const lines = output.split(/\r?\n/).filter(Boolean);
            // eslint-disable-next-line no-control-regex
            const plain = lines.map((l) => l.replace(/\u001b\[\d+m/g, ''));
            const passed = plain.find((l) => l.startsWith('Production game build PASSED: '));
            const summary = passed && !err
              ? passed.replace('Production game build PASSED: ', '').replace(/ in dist\/.*/, ' in the "dist" folder.')
              : (plain[plain.length - 1] ?? (err ? err.message : 'Build completed.'));
            if (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ ok: false, summary, output }));
              return;
            }
            res.end(JSON.stringify({ ok: true, summary, output }));
          },
        );
      });

      server.middlewares.use('/api/workbench/audio', (req, res) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) return;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ tracks: readAudioManifest(rootDir) }));
      });
    },
  };
}

function pixellabProxyPlugin(apiKey: string): Plugin {
  return {
    name: 'pixellab-dev-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/pixellab/status', (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ configured: Boolean(apiKey) }));
      });

      server.middlewares.use('/api/pixellab/', async (req, res) => {
        if (req.url === '/status' || req.url?.startsWith('/status?')) return;
        res.setHeader('Content-Type', 'application/json');

        if (!apiKey) {
          res.statusCode = 503;
          res.end(
            JSON.stringify({
              error: 'PIXELLAB_API_KEY is not set. Add it to .env.local and restart npm run dev.',
            }),
          );
          return;
        }

        const upstreamPath = req.url ?? '/';
        const upstreamUrl = `https://api.pixellab.ai${upstreamPath}`;

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

          const upstreamRes = await fetch(upstreamUrl, {
            method: req.method ?? 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          });

          const text = await upstreamRes.text();
          res.statusCode = upstreamRes.status;
          res.end(text);
        } catch (err) {
          res.statusCode = 502;
          res.end(
            JSON.stringify({
              error: 'PixelLab proxy request failed',
              detail: err instanceof Error ? err.message : String(err),
            }),
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Server-side only: never expose PIXELLAB_API_KEY in client bundles or define()
  const env = loadEnv(mode, process.cwd(), '');
  const pixellabKey = env.PIXELLAB_API_KEY ?? '';
  const buildTarget = process.env.VITE_BUILD_TARGET || env.VITE_BUILD_TARGET || 'workbench';

  return {
    base: buildTarget === 'game' ? './' : '/',
    plugins: [react(), pixellabProxyPlugin(pixellabKey), workbenchApiPlugin()],
    define: {
      __BUILD_TARGET__: JSON.stringify(buildTarget),
    },
    server: {
      port: 5173,
      strictPort: false,
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
    },
  };
});
