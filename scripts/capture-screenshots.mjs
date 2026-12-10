// Captures the visual QA screenshots (docs/screenshots/phase-02/).
// Usage: node scripts/capture-screenshots.mjs <baseUrl> <outDir> <prefix> [phase01]
// Requires a running static server (scripts/serve-dist.mjs). Uses the
// pre-installed Chromium with SwiftShader (software WebGL) – frame rates of
// this setup are not representative of real devices.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [baseUrl = 'http://localhost:4174/alpine-empire/', outDir = 'docs/screenshots/phase-02', prefix = 'after', mode = 'current'] = process.argv.slice(2);
const legacy = mode === 'phase01';
mkdirSync(outDir, { recursive: true });

const SAVE_KEY = 'alpine-empire.save';
const MID = { lift_capacity: 4, piste_grooming: 3, snowmaking: 2, ticket_office: 3, kiosk: 2, marketing: 2, parking: 1 };
const LATE = { ...MID, lift_capacity: 6, snowmaking: 4, marketing: 4, parking: 3, chairlift: 2, blue_piste: 2 };

function save(upgrades, money = 30000) {
  return {
    // phase-01 builds only know version 1; the new upgrades need version 2
    version: legacy ? 1 : 2,
    createdAt: Date.now() - 86_400_000,
    simTime: 4000,
    money,
    reputation: 70,
    snowDepth: 62,
    upgrades,
    stats: {},
    tutorial: { introSeen: true, firstUpgradeDone: true },
  };
}

const VIEWPORTS = {
  desktop: { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 },
  ipadLandscape: { viewport: { width: 1080, height: 810 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  ipadPortrait: { viewport: { width: 810, height: 1080 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  phonePortrait: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  phoneLandscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const SHOTS = [
  { name: 'desktop-overview', vp: 'desktop', save: save(MID) },
  { name: 'desktop-night', vp: 'desktop', save: save(MID), hour: 21.5, skipLegacy: true },
  { name: 'desktop-golden-hour', vp: 'desktop', save: save(LATE), hour: 17.4, skipLegacy: true },
  { name: 'ipad-landscape', vp: 'ipadLandscape', save: save(MID) },
  { name: 'ipad-portrait', vp: 'ipadPortrait', save: save(MID), panel: 'build' },
  { name: 'phone-portrait', vp: 'phonePortrait', save: save(MID) },
  { name: 'phone-landscape', vp: 'phoneLandscape', save: save(MID) },
  { name: 'closeup-talstation', vp: 'desktop', save: save(MID), view: 'village', skipLegacy: true },
  { name: 'closeup-chairlift', vp: 'desktop', save: save(LATE), view: 'chairlift', skipLegacy: true },
  { name: 'invest-before', vp: 'desktop', save: save(MID) },
  { name: 'invest-after', vp: 'desktop', save: save(LATE) },
  { name: 'facility-info-phone', vp: 'phonePortrait', save: save(LATE), select: 'chairlift', skipLegacy: true },
  { name: 'start-desktop', vp: 'desktop', save: save({}, 600) },
];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const shot of SHOTS) {
  if (legacy && shot.skipLegacy) continue;
  if (only && !only.includes(shot.name)) continue;
  const context = await browser.newContext({ ...VIEWPORTS[shot.vp], serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(
    ({ key, save }) => {
      localStorage.setItem(key, JSON.stringify({ ...save, lastTickAt: Date.now() }));
      localStorage.setItem('alpine-empire.settings', JSON.stringify({ quality: 'high', render3d: true, snowEffects: true, batterySaver: false, showFps: false, dayNight: 'cycle' }));
    },
    { key: SAVE_KEY, save: shot.save },
  );
  await page.goto(baseUrl);
  await page.getByTestId('continue-game').click();
  await page.waitForSelector('[data-testid="world-3d"][data-ready="true"]', { timeout: 60_000 });
  if (!legacy) {
    await page.evaluate(
      ({ hour, view }) => {
        const api = window.__alpine;
        if (!api) return;
        api.setTimeOfDay(hour ?? 11.5);
        if (view) api.setView(view, true);
      },
      { hour: shot.hour ?? null, view: shot.view ?? null },
    );
  }
  if (shot.panel) await page.getByTestId(`nav-${shot.panel}`).click();
  await page.waitForTimeout(3500);
  if (shot.select && !legacy) {
    await page.evaluate((id) => window.__alpine?.select(id), shot.select);
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: `${outDir}/${prefix}-${shot.name}.jpg`, type: 'jpeg', quality: 82 });
  if (errors.length) console.warn(shot.name, 'page errors:', errors);
  console.log('captured', shot.name);
  await context.close();
}
await browser.close();
