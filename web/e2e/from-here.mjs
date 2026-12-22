// Drives the From here view against a running dev or preview server, and saves pictures.
//   BASE_URL=http://localhost:5173 node e2e/from-here.mjs [slug,slug]
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = process.env.BASE_URL ?? 'http://localhost:5173';
const slugs = (process.argv[2] ?? 'early-career-saver,dual-income-family').split(',');
const shots = resolve(dirname(fileURLToPath(import.meta.url)), 'shots');
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const problems = [];
const expect = (condition, message) => {
  if (!condition) problems.push(message);
};

async function open(slug, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && !/status of 404/.test(m.text()) && problems.push(`${slug} console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${slug} pageerror: ${e.message}`));
  await page.goto(base);
  await page.getByTestId(`demo-${slug}`).click();
  await page.waitForFunction(() => window.__firesight?.run.getState().status === 'done', null, { timeout: 120_000 });
  await page.getByRole('tab', { name: 'From here' }).click();
  await page.getByTestId('from-here-pin').waitFor();
  return { context, page };
}
const takeaway = (page) => page.locator('[data-chart-card="odds-from-here"] [data-chart-takeaway]').innerText();
const picture = async (page, name) => {
  const box = await page.getByTestId('from-here-lead').evaluate((el) => {
    const scroller = el.closest('[data-results-scroll]');
    return scroller ? scroller.scrollHeight : document.body.scrollHeight;
  });
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width, height: Math.min(4000, box + 220) });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/from-here-${name}.png` });
  await page.setViewportSize(size);
};

for (const slug of slugs) {
  const { context, page } = await open(slug, { viewport: { width: 1440, height: 1000 } });
  console.log(`\n${slug}\n  ${await page.getByTestId('from-here-lead').innerText()}\n  ${await takeaway(page)}`);
  await picture(page, `${slug}-light`);

  // Keyboard, drag, typed values, the 30% test and back.
  const pin = page.getByTestId('from-here-pin');
  await pin.scrollIntoViewIfNeeded();
  const start = await takeaway(page);
  await pin.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const keyed = await takeaway(page);
  expect(keyed !== start, `${slug}: arrow keys should move the pin`);
  expect(await pin.evaluate((el) => el === document.activeElement), `${slug}: the pin should keep focus`);
  const box = await pin.boundingBox();
  await page.mouse.move(box.x + 22, box.y + 22);
  await page.mouse.down();
  await page.mouse.move(box.x + 122, box.y - 18, { steps: 6 });
  await page.mouse.up();
  const dragged = await takeaway(page);
  const at = await pin.boundingBox();
  expect(Math.abs(at.x - box.x - 100) < 14 && Math.abs(at.y - box.y + 40) < 3, `${slug}: the pin should follow the pointer, moved ${at.x - box.x}, ${at.y - box.y}`);
  const age = page.getByLabel('Age', { exact: true });
  await age.fill('60');
  await age.press('Enter');
  const savings = page.getByLabel('Savings', { exact: true });
  await savings.fill('1.5m');
  await savings.press('Enter');
  const typed = await takeaway(page);
  expect(/^At 60, stopped, with \$1\.5M:/.test(typed), `${slug}: typed values should land: ${typed}`);
  await page.getByRole('button', { name: 'What if it fell 30%?' }).click();
  const fell = await takeaway(page);
  expect(/^After a 30% fall to \$1\.05M at 60:/.test(fell), `${slug}: 30% fall: ${fell}`);
  await page.getByLabel('Lay one life over the map').selectOption('failing');
  await page.waitForTimeout(400);
  await picture(page, `${slug}-fell`);
  await page.getByRole('button', { name: 'Put it back' }).click();
  expect((await takeaway(page)) === typed, `${slug}: putting it back should restore the reading`);
  await page.getByRole('radio', { name: 'Still working' }).click();
  const working = await takeaway(page);
  expect(!/could lose/.test(working), `${slug}: no room to fall while working`);
  expect((await page.getByRole('button', { name: /fell 30%/ }).count()) === 0, `${slug}: no 30% button while working`);
  console.log(`  ${[keyed, dragged, typed, fell, working].join('\n  ')}`);
  await picture(page, `${slug}-working`);
  const card = page.locator('[data-chart-card="odds-from-here"]');

  // An edit re-runs the plan. The first report of a run is a few dozen lives, too few for a map:
  // the cards must stay up, and the spot must stay at its age. (Both grounds have a spot by now.)
  await page.evaluate(() => {
    window.__blanked = 0;
    window.__runs = 0;
    const look = () => {
      if (!document.querySelector('[data-testid="from-here-pin"]') || /NaN/.test(document.querySelector('[data-testid="from-here-pin"]').getAttribute('style'))) window.__blanked += 1;
    };
    new MutationObserver(look).observe(document.querySelector('#main'), { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    window.__firesight.run.subscribe((now, was) => {
      if (now.summary !== was.summary) window.__runs += 1;
    });
  });
  await page.getByRole('button', { name: /^Income/ }).click();
  await page.getByRole('button', { name: /^(Product manager|Software engineer)/ }).first().click();
  await page.getByLabel('Salary', { exact: true }).fill('170k');
  await page.getByLabel('Salary', { exact: true }).press('Enter');
  await page.waitForFunction(() => window.__runs >= 2 && window.__firesight.run.getState().status === 'done', null, { timeout: 60_000 });
  const rerun = await page.evaluate(() => ({ blanked: window.__blanked, runs: window.__runs }));
  expect(rerun.blanked === 0, `${slug}: the map should stay up through a re-run, was missing or broken ${rerun.blanked} times`);
  await page.getByRole('radio', { name: 'Stopped work' }).click();
  expect(/^At 60/.test(await takeaway(page)), `${slug}: the spot should stay at 60 after an edit: ${await takeaway(page)}`);

  // A tap in the pin's grab area but beside its dot places it.
  await pin.scrollIntoViewIfNeeded();
  const near = await pin.boundingBox();
  await page.mouse.click(near.x + 22, near.y + 6);
  const placed = await pin.boundingBox();
  expect(Math.abs(placed.y - near.y + 16) < 3, `${slug}: a click beside the dot should move the pin, moved ${placed.y - near.y}`);

  // A plan with no working lives, opened on "Still working": the view falls back to the stopped ones, and edits still do not blank it.
  await page.getByRole('radio', { name: 'Still working' }).click();
  const change = async (path, value) => {
    await page.evaluate(([at, to]) => {
      window.__runs = 0;
      window.__blanked = 0;
      window.__firesight.plan.getState().edit([{ op: 'set', path: at, value: to }]);
    }, [path, value]);
    await page.waitForFunction(() => window.__runs >= 2 && window.__firesight.run.getState().status === 'done', null, { timeout: 60_000 });
    return page.evaluate(() => window.__blanked);
  };
  expect((await change('/retirement/trigger', { type: 'already_retired' })) === 0, `${slug}: the map should stay up while the plan changes to one already retired`);
  const none = await takeaway(page);
  expect(!/still working/.test(none), `${slug}: with no working lives the stopped ones should show: ${none}`);
  expect((await change('/retirement/bequest_target', 1_000)) === 0, `${slug}: the map should stay up through an edit when only one ground is drawn`);
  await card.getByRole('button', { name: 'View as a table' }).click();
  expect((await card.locator('tbody tr').count()) > 20, `${slug}: the table should list the cells`);
  await context.close();

  const phone = await open(slug, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark' });
  await picture(phone.page, `${slug}-phone-dark`);
  const wide = await phone.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wide <= 0, `${slug}: the phone page scrolls sideways by ${wide}px`);
  const p = await phone.page.getByTestId('from-here-surface').boundingBox();
  await phone.page.getByTestId('from-here-surface').scrollIntoViewIfNeeded();
  const q = await phone.page.getByTestId('from-here-surface').boundingBox();
  const first = await takeaway(phone.page);
  await phone.page.touchscreen.tap(q.x + p.width * 0.7, q.y + p.height * 0.35);
  expect((await takeaway(phone.page)) !== first, `${slug}: a tap should place the pin`);
  await phone.context.close();
}
await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('\nFrom here: all checks passed');
