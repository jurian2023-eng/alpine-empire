// Captures real saves written by the published 0.4.0-alpha (live site):
// a 0.3.0 save is seeded (migrated by 0.4.0), the player orders a restaurant
// (construction project) and buys an upgrade, then localStorage + export file are stored.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'https://jurian2023-eng.github.io/alpine-empire/';
const out = process.argv[3] ?? 'tests/fixtures';
const v3 = JSON.parse(readFileSync('tests/fixtures/localstorage-save-0.3.0-alpha.json', 'utf8'));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
await ctx.addInitScript(({ save, settings }) => {
  if (sessionStorage.getItem('__seeded')) return;
  sessionStorage.setItem('__seeded', '1');
  localStorage.setItem('alpine-empire.save', JSON.stringify(save));
  localStorage.setItem('alpine-empire.settings', JSON.stringify(settings));
}, { save: v3, settings: { quality: 'low', render3d: false, snowEffects: false, batterySaver: false, showFps: false, dayNight: 'cycle' } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(url);
console.log('version', await page.evaluate(async () => (await (await fetch('version.json', { cache: 'no-store' })).json()).version));
await page.waitForTimeout(4000); await page.screenshot({ path: '/tmp/claude-0/s/612146040130/scratchpad/fx.png' }); console.log(await page.locator('[data-testid]').evaluateAll((els) => els.map((e) => e.dataset.testid).slice(0, 30).join(' ')));
await page.getByTestId('continue-game').click();
await page.getByTestId('hud-money').waitFor();
const close = page.getByRole('dialog').getByRole('button').first();
if (await page.getByTestId('offline-report').isVisible().catch(() => false)) await page.getByTestId('offline-report').getByRole('button').last().click();
await page.waitForTimeout(500);
await page.getByTestId('nav-construct').click();
await page.getByTestId('construct-tab-sites').click();
await page.getByTestId('group-all').click();
await page.getByTestId('buy-restaurant').click();
await page.waitForTimeout(500);
await page.getByTestId('nav-build').click();
await page.getByTestId('buy-marketing').click();
await page.waitForTimeout(3000);
await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
const raw = await page.evaluate(() => localStorage.getItem('alpine-empire.save'));
const save = JSON.parse(raw);
console.log('save', save.version, save.appVersion, 'projects', JSON.stringify(save.state.construction), 'money', save.state.money, 'marketing', save.state.upgrades.marketing);
writeFileSync(`${out}/localstorage-save-0.4.0-alpha.json`, raw);
await page.getByTestId('nav-settings').click();
const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-save').click()]);
copyFileSync(await download.path(), `${out}/export-0.4.0-alpha.json`);
console.log('export', download.suggestedFilename());
await browser.close();
