// Usage: node scripts/capture-fixture-050.mjs [url] [ordner]
// Captures real saves written by the published 0.5.0-alpha (live site):
// the real 0.4.0 save is seeded (migrated v4 → v5 by 0.5.0), the player hires
// an extra lift employee and buys an upgrade, then localStorage + export file are stored.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'https://jurian2023-eng.github.io/alpine-empire/';
const out = process.argv[3] ?? 'tests/fixtures';
const v4 = JSON.parse(readFileSync('tests/fixtures/localstorage-save-0.4.0-alpha.json', 'utf8'));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
await ctx.addInitScript(({ save, settings }) => {
  if (sessionStorage.getItem('__seeded')) return;
  sessionStorage.setItem('__seeded', '1');
  localStorage.setItem('alpine-empire.save', JSON.stringify(save));
  localStorage.setItem('alpine-empire.settings', JSON.stringify(settings));
}, { save: v4, settings: { quality: 'low', render3d: false, snowEffects: false, batterySaver: false, showFps: false, dayNight: 'cycle' } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(url);
console.log('version', await page.evaluate(async () => (await (await fetch('version.json', { cache: 'no-store' })).json()).version));
await page.getByTestId('continue-game').click();
await page.getByTestId('hud-money').waitFor();
const close = page.getByTestId('offline-close');
if (await close.isVisible().catch(() => false)) await close.click();
await page.waitForTimeout(500);
await page.getByTestId('nav-management').click();
await page.getByTestId('mgmt-tab-staff').click();
await page.getByTestId('hire-lift').click();
await page.waitForTimeout(500);
await page.getByTestId('nav-build').click();
await page.getByTestId('buy-kiosk').click();
await page.waitForTimeout(3000);
await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
const raw = await page.evaluate(() => localStorage.getItem('alpine-empire.save'));
const save = JSON.parse(raw);
console.log('save', save.version, save.appVersion, 'money', save.state.money, 'kiosk', save.state.upgrades.kiosk, 'staff', JSON.stringify(save.state.management?.staff));
writeFileSync(`${out}/localstorage-save-0.5.0-alpha.json`, raw);
await page.getByTestId('nav-settings').click();
const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-save').click()]);
copyFileSync(await download.path(), `${out}/export-0.5.0-alpha.json`);
console.log('export', download.suggestedFilename());
await browser.close();
