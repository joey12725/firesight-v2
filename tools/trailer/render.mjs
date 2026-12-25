// node render.mjs still 3.2,12 out/      -> PNG stills
// node render.mjs frames 0 90 30 out/ 4  -> JPEG frames, split over 4 browsers
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = createServer((q, r) => { const f = join(here, decodeURIComponent(new URL(q.url, 'http://x').pathname)); try { const d = readFileSync(f); r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end(); } }).listen(0);
await new Promise((ok) => server.once('listening', ok));
const [mode, ...rest] = process.argv.slice(2);
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
async function open() {
  const browser = await chromium.launch({ args }); const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('pageerror', e.message)); page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text()) && console.log(m.type(), m.text().slice(0, 900)));
  await page.goto(`http://localhost:${server.address().port}/index.html`); await page.waitForFunction(() => window.ready, null, { timeout: 120000 }); return { browser, page };
}
const shot = async (page, t, path, o) => { await page.evaluate((t) => window.seek(t), t); await page.screenshot({ path, ...o }); };
if (mode === 'still') {
  const times = rest[0].split(',').map(Number), out = rest[1]; mkdirSync(out, { recursive: true });
  const workers = Math.min(Number(rest[2] ?? 2), times.length);
  await Promise.all(Array.from({ length: workers }, async (_, w) => { const { browser, page } = await open();
    for (let i = w; i < times.length; i += workers) { const s = Date.now(); await shot(page, times[i], join(out, `s${times[i].toFixed(2).padStart(5, '0')}.png`)); console.log(times[i], Date.now() - s, 'ms'); } await browser.close(); }));
} else {
  const [from, to, fps, out, n = 4] = rest; mkdirSync(out, { recursive: true });
  const todo = []; for (let f = Math.round(from * fps); f < Math.round(to * fps); f++) todo.push(f);
  const total = todo.length, start = Date.now(); let done = 0;
  await Promise.all(Array.from({ length: Number(n) }, async () => { const { browser, page } = await open();
    for (let f; (f = todo.shift()) !== undefined;) { const p = join(out, `f${String(f).padStart(5, '0')}.jpg`); if (!existsSync(p)) await shot(page, f / fps, p, { type: 'jpeg', quality: 96 }); if (++done % 100 === 0) console.log(done, '/', total, ((Date.now() - start) / done).toFixed(0), 'ms/frame'); } await browser.close(); }));
}
server.close();
