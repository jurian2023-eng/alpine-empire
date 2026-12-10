// Phase 03 UI screenshots (phone portrait, iPhone 12 size).
// Usage: node scripts/capture-ui-phase03.mjs <outDir> [baseUrl]   (server: node scripts/serve-dist.mjs)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'docs/screenshots/phase-03';
mkdirSync(out, { recursive: true });
const base = process.argv[3] ?? 'http://localhost:4174/alpine-empire/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const MID = { lift_capacity: 1, piste_grooming: 1, snowmaking: 0, ticket_office: 0, kiosk: 0, marketing: 0, parking: 0, chairlift: 0, blue_piste: 0 };
const LATE = { lift_capacity: 6, piste_grooming: 4, snowmaking: 4, ticket_office: 4, kiosk: 4, marketing: 4, parking: 3, chairlift: 2, blue_piste: 2 };
const shots = [
  { name: 'world-start', up: MID, panel: null },
  { name: 'world-late', up: LATE, panel: null },
  { name: 'build', up: MID, panel: 'build' },
  { name: 'build-scrolled', up: MID, panel: 'build', scroll: 420 },
  { name: 'build-expanded', up: LATE, panel: 'build', expand: true },
  { name: 'fin-overview', up: LATE, panel: 'finance' },
  { name: 'fin-history', up: LATE, panel: 'finance', tab: 'history', expand: true },
  { name: 'fin-guests', up: LATE, panel: 'finance', tab: 'guests', expand: true },
  { name: 'fin-price', up: LATE, panel: 'finance', tab: 'price', expand: true, slider: 120 },
  { name: 'fin-invest', up: LATE, panel: 'finance', tab: 'invest', expand: true },
];
const only = process.env.ONLY?.split(',');
for (const s of shots) {
  if (only && !only.includes(s.name)) continue;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.addInitScript(({ up }) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    // offline 30 h before → history fills via the real offline code
    localStorage.setItem('alpine-empire.save', JSON.stringify({ version: 2, createdAt: Date.now() - 2e8, lastTickAt: Date.now() - 30 * 3600e3, simTime: 4000, money: 30000, reputation: 70, snowDepth: 62, upgrades: up, stats: {}, tutorial: { introSeen: true, firstUpgradeDone: true } }));
    localStorage.setItem('alpine-empire.settings', JSON.stringify({ quality: 'medium', render3d: true, snowEffects: false, batterySaver: false, showFps: false, dayNight: 'fixed' }));
  }, { up: s.up });
  await page.goto(base);
  await page.getByTestId('continue-game').click();
  await page.waitForSelector('[data-testid="world-3d"][data-ready="true"]', { timeout: 60_000 });
  const rep = page.getByTestId('offline-report');
  if (await rep.isVisible().catch(() => false)) await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if (await rep.isVisible().catch(() => false)) await rep.getByRole('button').first().click();
  await page.waitForTimeout(2500);
  if (s.panel) await page.getByTestId(`nav-${s.panel}`).click();
  if (s.expand) await page.getByTestId('panel-expand').click();
  if (s.tab) await page.getByTestId(`fin-tab-${s.tab}`).click();
  if (s.slider) await page.getByTestId('price-slider').fill(String(s.slider));
  await page.waitForTimeout(800);
  if (s.scroll) await page.locator('.panel-body').evaluate((el, y) => (el.scrollTop = y), s.scroll);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/phone-${s.name}.jpg`, type: 'jpeg', quality: 82 });
  console.log('ok', s.name);
  await ctx.close();
}
await browser.close();
