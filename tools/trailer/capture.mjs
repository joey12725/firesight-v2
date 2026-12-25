// Films the real app: node capture.mjs <outDir> [shot,...]   (BASE_URL defaults to the vite preview)
// Every shot is a run of screenshots of a chart while the pointer sweeps across it.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
const base = process.env.BASE_URL ?? 'http://localhost:4173', out = process.argv[2], only = process.argv[3]?.split(',');
const browser = await chromium.launch();
const settled = (p) => p.waitForFunction(() => { const r = window.__firesight.run.getState(); return r.status === 'done' && !r.stale && r.scenarios.every((s) => s.paired); }, null, { timeout: 240000 });
async function open(slug, { width = 1280, height = 1400, settings = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: 'dark', deviceScaleFactor: 2 }); const page = await ctx.newPage();
  await ctx.addInitScript(() => localStorage.setItem('firesight.settings', JSON.stringify({ state: { theme: 'dark', editorOpen: false, assistantOpen: false }, version: 1 })));
  await page.goto(base); await page.getByTestId(`demo-${slug}`).click();
  await page.evaluate((s) => window.__firesight.settings.getState().set({ theme: 'dark', editorOpen: false, assistantOpen: false, ...s }), settings);
  await settled(page); return { ctx, page };
}
const go = async (page, view) => { await page.getByRole('tab', { name: view, exact: true }).click(); await page.waitForTimeout(1200); };
/** `n` screenshots of `loc` with the pointer moving from (x0,y0) to (x1,y1), as fractions of `over`. */
async function sweep(page, name, loc, over, [x0, y0, x1, y1], n = 80) {
  await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  const dir = `${out}/${name}`; mkdirSync(dir, { recursive: true });
  const clip = await loc.boundingBox(), b = await over.boundingBox();
  for (let i = 0; i < n; i++) { const k = i / (n - 1); await page.mouse.move(b.x + b.width * (x0 + (x1 - x0) * k), b.y + b.height * (y0 + (y1 - y0) * k)); await page.waitForTimeout(25);
    await page.screenshot({ path: `${dir}/${String(i).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 93, clip }); }
  console.log(name, Math.round(clip.width), 'x', Math.round(clip.height));
}
const card = (page, id) => page.locator(`[data-chart-card="${id}"]`).first();
const shots = {
  async survey() { // what charts exist, view by view
    const { ctx, page } = await open('startup-employee');
    for (const v of ['Overview', 'Outcomes', 'From here', 'Cash flow', 'Equity', 'What matters', 'Scenarios', 'Life stories', 'Assumptions']) {
      await go(page, v); await page.waitForTimeout(2500);
      const ids = await page.evaluate(() => [...document.querySelectorAll('[data-chart-card]')].map((e) => `${e.dataset.chartCard} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
      console.log(v, ids); await page.screenshot({ path: `${out}/survey-${v.replace(' ', '-')}.jpg`, type: 'jpeg', quality: 80 }); }
    await ctx.close();
  },
  async overview() { const { ctx, page } = await open('dual-income-family'); await go(page, 'Overview'); await page.waitForTimeout(1500);
    const a = card(page, 'net-worth-by-age'); await sweep(page, 'overview-a', a, a.locator('[data-chart-frame]').first(), [0.08, 0.35, 0.9, 0.35]);
    const b = card(page, 'age-work-becomes-optional'); await sweep(page, 'overview-b', b, b, [0.15, 0.6, 0.8, 0.6], 20); await ctx.close(); },
  async outcomes() { const { ctx, page } = await open('early-career-saver', { height: 1500 }); await go(page, 'Outcomes'); await page.waitForTimeout(1500);
    const a = card(page, 'early-returns-and-endings'); await sweep(page, 'outcomes-a', a, a, [0.15, 0.6, 0.75, 0.45]);
    const b = card(page, 'retirement-ages'); await sweep(page, 'outcomes-b', b, b, [0.1, 0.5, 0.8, 0.5], 20); await ctx.close(); },
  async fromhere() { const { ctx, page } = await open('dual-income-family'); await go(page, 'From here'); await page.getByTestId('from-here-pin').waitFor();
    const a = card(page, 'odds-from-here'), m = page.getByTestId('from-here-surface'); await a.scrollIntoViewIfNeeded(); const b = await m.boundingBox();
    await page.mouse.move(b.x + b.width * 0.28, b.y + b.height * 0.5); await page.mouse.down(); await sweep(page, 'fromhere-a', a, m, [0.28, 0.5, 0.72, 0.3]); await page.mouse.up(); await ctx.close(); },
  async cashflow() { const { ctx, page } = await open('dual-income-family'); await go(page, 'Cash flow'); await page.getByTestId('cash-flow-lead').waitFor();
    const a = card(page, 'money-in-and-out-by-age'); await sweep(page, 'cashflow-a', a, a.locator('[data-chart-frame]').first(), [0.06, 0.4, 0.92, 0.4]);
    const b = page.locator('[data-chart-card^="money-flow-age"]').first(); await sweep(page, 'cashflow-b', b, b, [0.1, 0.95, 0.1, 0.95], 2); await ctx.close(); },
  async equity() { const { ctx, page } = await open('startup-employee'); await go(page, 'Equity'); await page.waitForFunction(() => !/being simulated|Simulating/.test(document.querySelector('[data-testid=equity-view]')?.textContent ?? 'Simulating'), null, { timeout: 120000 });
    const a = card(page, 'equity-cash-by-age'); await sweep(page, 'equity-a', a, a, [0.08, 0.55, 0.9, 0.5]);
    const d = card(page, 'equity-net-proceeds'); await sweep(page, 'equity-d', d, d, [0.05, 0.75, 0.95, 0.7], 20);
    const b = card(page, 'plan-by-company-outcome'); await sweep(page, 'equity-b', b, b, [0.2, 0.3, 0.8, 0.9], 20);
    const c = card(page, 'equity-company-outcomes'); await sweep(page, 'equity-c', c, c, [0.1, 0.6, 0.9, 0.6], 12); await ctx.close(); },
  async levers() { const { ctx, page } = await open('dual-income-family'); await go(page, 'What matters'); await page.getByTestId('lead-sentence').waitFor({ timeout: 120000 });
    const m = card(page, 'trade-off-map'); await m.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => { const t = document.querySelector('[data-chart-card="trade-off-map"]')?.textContent ?? ''; const all = document.querySelector('main')?.textContent ?? ''; return /lives per cell/.test(t) && !/coarse pass|so far/.test(t) && !/Sharpening|Early picture|Updating/.test(all); }, null, { timeout: 500000 });
    await sweep(page, 'levers-a', m, m.locator('[data-chart-frame]').first(), [0.12, 0.75, 0.9, 0.2]);
    const b = page.locator('[data-chart-card^="what-moves"]').first(); await sweep(page, 'levers-b', b, b, [0.5, 0.2, 0.5, 0.95], 20); await ctx.close(); },
  async scenarios() { const { ctx, page } = await open('dual-income-family', { height: 1800 }); await page.getByLabel('Lives to simulate').getByText('10k', { exact: true }).click(); await go(page, 'Scenarios');
    // Every ready-made what-if at once, ranked against the plan.
    const keys = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="quick-"]')].map((e) => e.dataset.testid)); console.log(keys.join(' '));
    for (const k of keys) { const b = page.getByTestId(k); if (await b.count()) await b.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(150); }
    await settled(page); await page.waitForTimeout(1500);
    const a = card(page, 'scenarios-ranked-success'); await sweep(page, 'scenarios-a', a, a, [0.5, 0.25, 0.6, 0.85]);
    const b = card(page, 'net-worth-plan-against-scenario'); await sweep(page, 'scenarios-b', b, b, [0.1, 0.6, 0.9, 0.5], 20);
    const c = card(page, 'spending-plan-against-scenario'); await sweep(page, 'scenarios-c', c, c, [0.1, 0.6, 0.9, 0.5], 20); await ctx.close(); },
  async lives() { const { ctx, page } = await open('dual-income-family'); await go(page, 'Life stories'); await page.getByTestId('life-headline').waitFor({ timeout: 60000 }); await page.waitForTimeout(1200);
    const a = page.locator('[data-chart-card^="life-"]').first(); await sweep(page, 'lives-a', a, a.locator('[data-chart-frame]').first(), [0.05, 0.4, 0.92, 0.4]);
    const b = page.locator('[data-chart-card$="-income-spending-tax"]').first(); await sweep(page, 'lives-b', b, b, [0.05, 0.5, 0.92, 0.5], 20); await ctx.close(); },
  async assumptions() { const { ctx, page } = await open('dual-income-family'); await go(page, 'Assumptions'); await page.waitForTimeout(1500);
    const a = card(page, 'historical-record'); await sweep(page, 'assumptions-a', a, a, [0.06, 0.6, 0.95, 0.6]);
    const b = card(page, 'market-models-30-year-returns'); await sweep(page, 'assumptions-b', b, b, [0.2, 0.5, 0.9, 0.5], 12); await ctx.close(); },
};
mkdirSync(out, { recursive: true });
const todo = Object.entries(shots).filter(([k]) => (only ? only.includes(k) : k !== 'survey'));
await Promise.all([0, 1, 2].map(async () => { for (let s; (s = todo.shift());) await s[1]().catch((e) => console.log(s[0], 'FAILED', e.message.slice(0, 400))); }));
await browser.close();
