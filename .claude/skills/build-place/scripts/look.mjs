// Pictures of a place in the real game. Nothing it does is ever saved.
// node look.mjs PLACE_ID OUT_FOLDER [--from "5,7"] [--walk "Left3,Up5"] [--moments all|"label,label"] [--rest] [--talk] [--watch 8]
// --from starts the walk on that square, which is the sure way to see inside a house: villagers can block a long walk.
// --rest sends every hero out of the Force first, so they stand in their own corners. --watch takes that many pictures in a row.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [id, out, ...rest] = process.argv.slice(2);
const has = (n) => rest.includes(`--${n}`);
const opt = (n) => (has(n) ? rest[rest.indexOf(`--${n}`) + 1] : undefined);
const url = process.env.GAME_URL ?? 'http://localhost:5173';
if (!(await fetch(url).catch(() => null))) { console.error(`The game is not running at ${url}. Start it with: npm run dev`); process.exit(1); }
mkdirSync(out, { recursive: true });
const executablePath = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1700, height: 1500 } });
page.on('pageerror', (e) => console.log('PROBLEM ON THE PAGE:', e.message));
await page.route('**/api/**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
if (opt('from')) {
  const [col, row] = opt('from').split(',').map(Number);
  await page.route('**/src/data/town_maps.json*', async (r) => {
    const res = await r.fetch();
    const { default: maps } = await import(`data:text/javascript,${encodeURIComponent(await res.text())}`);
    for (const m of maps) if (m.id === id) m.start = { col, row };
    await r.fulfill({ response: res, body: `export default ${JSON.stringify(maps)}` });
  });
}
const pictures = page.waitForResponse((r) => r.url().includes('/api/workbench/assets'));
await page.goto(`${url}/#/place/${id}`);
await pictures;
await page.waitForTimeout(2500);
if (!(await page.getByRole('button', { name: 'Play from here' }).count())) { console.error(`The game has no place "${id}". Was it saved?`); await browser.close(); process.exit(1); }
await page.screenshot({ path: `${out}/${id}_map.png` });
await page.getByRole('button', { name: 'Play from here' }).click();
await page.waitForTimeout(3500);
const press = (name) => page.getByRole('button', { name }).first().click();
if (has('rest')) {
  await press(/^The Force/);
  await page.waitForTimeout(400);
  const leave = page.getByRole('button', { name: /^Leave$/ });
  while (await leave.count()) await leave.first().click();
  await press('Walk around');
  await page.waitForTimeout(2500);
}
if (has('moments')) {
  // The moment buttons are the ones that can be switched on and off.
  const labels = opt('moments') === 'all' ? (await page.locator('button[aria-pressed]').allInnerTexts()).filter((t) => !/^(Moving tiles|Sound)/.test(t)) : opt('moments').split(',');
  for (const l of labels) await press(l.trim());
  await page.waitForTimeout(700);
}
const shot = (n) => page.locator('canvas').first().screenshot({ path: `${out}/${id}_${n}.png` });
await shot('start');
for (const [i, leg] of (opt('walk') ?? '').split(',').filter(Boolean).entries()) {
  const [, way, n] = /^(Left|Right|Up|Down)(\d*)$/.exec(leg.trim());
  for (let k = 0; k < Number(n || 1); k++) { await page.keyboard.down(`Arrow${way}`); await page.waitForTimeout(90); await page.keyboard.up(`Arrow${way}`); await page.waitForTimeout(420); }
  await shot(`walk${i + 1}`);
}
if (has('talk')) { await page.keyboard.press('Enter'); await page.waitForTimeout(1500); await page.locator('.play-frame').first().screenshot({ path: `${out}/${id}_talk.png` }); }
for (let i = 0; i < Number(opt('watch') ?? 0); i++) { await shot(`watch${i}`); await page.waitForTimeout(150); }
await browser.close();
console.log('pictures are in', out);
