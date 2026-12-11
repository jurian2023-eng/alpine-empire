import { spawn } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { continueGame, CURRENT_SAVE_VERSION, expectLevel, makeSave, openCard, readMoney, SAVE_KEY, seedSave } from './helpers';

interface DebugInfo {
  frames: number;
  skiers: number;
  chairs: number;
  chairlift: boolean;
  bluePiste: boolean;
  selected: string | null;
  hour: number;
  camera: { target: number[]; distance: number; view: string | null; flying: boolean };
}

const debug = (page: Page) => page.evaluate(() => (window as unknown as { __alpine: { info: () => unknown } }).__alpine.info()) as Promise<DebugInfo>;

/** Current-format (version 2) save. */
function saveV2(upgrades: Record<string, number>, money: number): Record<string, unknown> {
  return makeSave({ version: 2, money, reputation: 60, upgrades: { lift_capacity: 1, ...upgrades } });
}

async function waitFor3D(page: Page): Promise<boolean> {
  // Browsers without WebGL 2 (e.g. headless Firefox here) show the 2D view instead.
  await expect(page.locator('[data-testid="world-3d"][data-ready="true"], [data-testid="world-2d"]')).toBeVisible({ timeout: 45_000 });
  return page.getByTestId('world-3d').isVisible();
}

async function hudNumber(page: Page, id: string): Promise<number> {
  const text = await page.getByTestId(id).locator('.kpi__value').innerText();
  return Number(text.replace(/[^\d-]/g, ''));
}

test.describe('chairlift and blue piste', () => {
  test('chairlift unlocks and is ordered as a construction project', async ({ page }) => {
    await seedSave(page, saveV2({ lift_capacity: 3, parking: 4, marketing: 4 }, 25_000));
    await page.goto('./');
    await continueGame(page);
    await waitFor3D(page);
    await openCard(page, 'chairlift');
    const card = page.getByTestId('upgrade-chairlift');
    await expect(card).toHaveAttribute('data-status', 'available');
    await expect(page.getByTestId('site-chairlift')).toHaveText('Verfügbar');
    await expect(page.getByTestId('time-chairlift')).toContainText('Min');
    await expect(page.getByTestId('buy-chairlift')).toContainText('Bauen');
    await expect(page.getByTestId('upgrade-blue_piste')).toHaveAttribute('data-status', 'locked');
    const capacityBefore = await hudNumber(page, 'hud-capacity');
    const moneyBefore = await readMoney(page);
    await page.getByTestId('buy-chairlift').click();
    // paid now, built later: level 0 until the crew is done, capacity unchanged
    await expect(card).toHaveAttribute('data-status', 'in_construction');
    await expect(page.getByTestId('site-chairlift')).toHaveText('Im Bau');
    await expect(page.getByTestId('project-chairlift')).toBeVisible();
    await expect(page.getByTestId('level-chairlift')).toHaveText('0');
    expect(await readMoney(page)).toBeLessThan(moneyBefore - 9000);
    expect(await hudNumber(page, 'hud-capacity')).toBe(capacityBefore);
    await expect(page.getByTestId('nav-projects')).toHaveText('1');
    // a piste can be planned while its lift is being built
    await expect(page.getByTestId('upgrade-blue_piste')).not.toHaveAttribute('data-status', 'locked');
    await page.getByTestId('construct-tab-projects').click();
    await expect(page.getByTestId('proj-chairlift')).toHaveAttribute('data-status', 'building');
  });

  test('a construction project finishes online: level, capacity, notice and 3D lift', async ({ page }) => {
    test.setTimeout(150_000);
    const save = saveV2({ lift_capacity: 3, parking: 4, marketing: 4 }, 25_000);
    // 45 seconds of work left on the chairlift (the title screen already counts as time)
    await seedSave(page, { ...save, version: CURRENT_SAVE_VERSION, construction: { projects: [{ id: 'chairlift', toLevel: 1, cost: 9800, duration: 240, progress: 195 }] } });
    await page.goto('./');
    await continueGame(page);
    const capacityBefore = await hudNumber(page, 'hud-capacity');
    await expectLevel(page, 'chairlift', 0);
    await expect(page.getByTestId('site-chairlift')).toHaveText('Im Bau');
    await expect(page.locator('.toast').filter({ hasText: 'fertiggestellt' })).toBeVisible({ timeout: 90_000 });
    const has3d = await waitFor3D(page);
    await expectLevel(page, 'chairlift', 1);
    await expect.poll(() => hudNumber(page, 'hud-capacity')).toBeGreaterThan(capacityBefore);
    await expect(page.getByTestId('site-chairlift')).toHaveText('Fertiggestellt');
    await page.getByTestId('construct-tab-projects').click();
    await expect(page.getByTestId('projects-empty')).toBeVisible();
    await expect(page.getByTestId('completed-list')).toContainText('Sesselbahn');
    if (has3d) {
      await expect.poll(async () => (await debug(page)).chairlift).toBe(true);
      await expect.poll(async () => (await debug(page)).chairs).toBeGreaterThan(10);
    }
  });

  test('construction continues offline and the report lists the completion', async ({ page }) => {
    const save = saveV2({ lift_capacity: 3, chairlift: 1, parking: 4 }, 20_000);
    await seedSave(
      page,
      { ...save, version: CURRENT_SAVE_VERSION, construction: { projects: [{ id: 'blue_piste', toLevel: 1, cost: 6000, duration: 180, progress: 0 }] } },
      20 * 60_000,
    );
    await page.goto('./');
    await continueGame(page);
    const has3d = await waitFor3D(page);
    await expect(page.getByTestId('offline-completed')).toContainText('Blaue Piste');
    await page.getByTestId('offline-close').click();
    await expectLevel(page, 'blue_piste', 1);
    if (has3d) await expect.poll(async () => (await debug(page)).bluePiste).toBe(true);
  });

  test('a phase-01 save (version 1) loads and is migrated to the current version', async ({ page }) => {
    await seedSave(page, makeSave({ money: 4321, upgrades: { lift_capacity: 4, kiosk: 2 } }));
    await page.goto('./');
    await continueGame(page);
    await expectLevel(page, 'lift_capacity', 4);
    await expectLevel(page, 'kiosk', 2);
    await expectLevel(page, 'chairlift', 0);
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('save-now').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.version).toBe(CURRENT_SAVE_VERSION);
    expect(stored.state?.upgrades?.chairlift ?? stored.upgrades?.chairlift).toBe(0);
  });
});

test.describe('camera and facility interaction', () => {
  test('preset views fly the camera and a tap opens the facility sheet', async ({ page }, testInfo) => {
    await seedSave(page, saveV2({ lift_capacity: 2 }, 50_000));
    await page.goto('./');
    await continueGame(page);
    test.skip(!(await waitFor3D(page)), 'no WebGL 2 in this browser');
    await page.getByTestId('view-toggle').click();
    await page.getByTestId('view-village').click();
    await expect.poll(async () => (await debug(page)).camera.view).toBe('village');
    await expect.poll(async () => (await debug(page)).camera.flying, { timeout: 20_000 }).toBe(false);
    expect((await debug(page)).camera.distance).toBeLessThan(140);

    const point = await page.evaluate(() => (window as unknown as { __alpine: { project: (id: string) => { x: number; y: number; visible: boolean } } }).__alpine.project('talstation'));
    expect(point.visible).toBe(true);
    await page.mouse.click(point.x, point.y);
    await expect(page.getByTestId('facility-sheet')).toHaveAttribute('data-facility', 'talstation');
    await expect.poll(async () => (await debug(page)).selected).toBe('talstation');
    await page.getByTestId('sheet-close').click();
    await expect(page.getByTestId('facility-sheet')).toHaveCount(0);

    await page.getByTestId('view-toggle').click();
    await page.getByTestId('view-overview').click();
    await expect.poll(async () => (await debug(page)).camera.view).toBe('overview');
    await expect.poll(async () => (await debug(page)).camera.flying, { timeout: 20_000 }).toBe(false);

    // a drag pans the camera and must not select anything (mouse projects only;
    // emulated touch gestures are not reproducible with page.mouse)
    if (testInfo.project.use.hasTouch) return;
    const before = (await debug(page)).camera.target;
    await page.mouse.move(600, 400);
    await page.mouse.down();
    await page.mouse.move(450, 330, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByTestId('facility-sheet')).toHaveCount(0);
    await expect.poll(async () => (await debug(page)).camera.target.join()).not.toBe(before.join());
    await expect.poll(async () => (await debug(page)).camera.view).toBeNull();

  });

  test('the sheet guards against an accidental purchase and links to the build menu', async ({ page }) => {
    await seedSave(page, saveV2({ lift_capacity: 1 }, 50_000));
    await page.goto('./');
    await continueGame(page);
    await waitFor3D(page);
    const has3d = await page.getByTestId('world-3d').isVisible();
    if (has3d) {
      // open and inspect within the same frames: the buy button starts disarmed
      // observe the button the moment it is inserted – independent of render speed
      const disabledRightAway = await page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const obs = new MutationObserver(() => {
              const btn = document.querySelector('[data-testid="sheet-buy"]') as HTMLButtonElement | null;
              if (btn) {
                obs.disconnect();
                resolve(btn.disabled);
              }
            });
            obs.observe(document.body, { childList: true, subtree: true });
            (window as unknown as { __alpine: { select: (id: string) => void } }).__alpine.select('tbar');
          }),
      );
      expect(disabledRightAway).toBe(true);
    } else {
      await page.getByTestId('fallback-tbar').click();
    }
    const sheet = page.getByTestId('facility-sheet');
    await expect(sheet).toHaveAttribute('data-facility', 'tbar');
    await expect(sheet).toContainText('Förderleistung');
    await expect(sheet).toContainText('Betriebskosten');
    // armed only after a short delay – the opening tap cannot buy
    await expect(page.getByTestId('sheet-buy')).toBeEnabled();
    await page.getByTestId('sheet-buy').click();
    await expect(sheet).toContainText('Stufe 2/');
    await page.getByTestId('sheet-menu').click();
    await expect(page.getByTestId('build-panel')).toBeVisible();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('2');
  });

  test('the 2D view lists the new facilities and opens the same sheet', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('alpine-empire.settings', JSON.stringify({ render3d: false })));
    await seedSave(page, saveV2({ lift_capacity: 3, chairlift: 1, blue_piste: 1 }, 1000));
    await page.goto('./');
    await continueGame(page);
    await expect(page.getByTestId('world-2d')).toBeVisible();
    await page.getByTestId('fallback-chairlift').click();
    await expect(page.getByTestId('facility-sheet')).toHaveAttribute('data-facility', 'chairlift');
    await expect(page.getByTestId('sheet-capacity')).toContainText('P./Std');
  });
});

test.describe('day–night and diagnostics', () => {
  test('always-day option and clock are purely visual', async ({ page }) => {
    await seedSave(page, saveV2({}, 1000));
    await page.goto('./');
    await continueGame(page);
    test.skip(!(await waitFor3D(page)), 'no WebGL 2 in this browser');
    await expect(page.getByTestId('clock')).toContainText(/\d\d:\d\d/);
    const net = await hudNumber(page, 'hud-net');
    await page.evaluate(() => (window as unknown as { __alpine: { setTimeOfDay: (h: number) => void } }).__alpine.setTimeOfDay(22));
    await expect.poll(async () => (await debug(page)).hour).toBe(22);
    // income keeps running at night (small drift only from the reputation trend)
    expect(Math.abs((await hudNumber(page, 'hud-net')) - net)).toBeLessThan(Math.max(50, net * 0.03));
    await page.evaluate(() => (window as unknown as { __alpine: { setTimeOfDay: (h: number | null) => void } }).__alpine.setTimeOfDay(null));
    await page.getByTestId('nav-settings').click();
    await page.locator('label', { has: page.getByTestId('toggle-daynight') }).click();
    await page.getByTestId('panel-close').click();
    await expect(page.getByTestId('clock')).toContainText('Immer Tag');
    await expect.poll(async () => (await debug(page)).hour).toBe(11.5);
    expect(await page.evaluate(() => localStorage.getItem('alpine-empire.settings'))).toContain('"dayNight":"day"');
  });

  test('falls back to 2D on devices with WebGL 1 only', async ({ page }) => {
    await page.addInitScript(() => {
      const proto = HTMLCanvasElement.prototype as unknown as { getContext: (this: HTMLCanvasElement, type: string, ...args: unknown[]) => unknown };
      const original = proto.getContext;
      proto.getContext = function (type: string, ...args: unknown[]) {
        if (type === 'webgl2') return null;
        return original.call(this, type, ...args);
      };
    });
    await seedSave(page, saveV2({}, 1000));
    await page.goto('./');
    await continueGame(page);
    await expect(page.getByTestId('world-2d')).toBeVisible();
    await expect(page.locator('.world__notice')).toContainText('WebGL 2');
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('diagnostics').locator('summary').click();
    await expect(page.getByTestId('diag-webgl2')).toHaveText('nein');
  });
});

test.describe('offline start and updates (service worker)', () => {
  test('starts offline after the first visit (server switched off)', async ({ page, browserName }, testInfo) => {
    test.skip(browserName === 'firefox', 'service workers are not available in Playwright Firefox');
    test.skip(!!process.env.LIVE_URL, 'needs the local server – live offline start: tests/e2e/live.spec.ts');
    // A private server that can really go away – more realistic than network emulation,
    // which in Playwright's WebKit also blocks the service worker.
    const port = 4300 + testInfo.workerIndex * 7 + (testInfo.repeatEachIndex % 7);
    const base = `http://localhost:${port}/alpine-empire/`;
    const server = spawn(process.execPath, ['scripts/serve-dist.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
    try {
      await expect.poll(() => fetch(base).then((r) => r.status).catch(() => 0), { timeout: 10_000 }).toBe(200);
      await page.goto(base);
      await page.getByTestId('start-game').click();
      await page.getByTestId('intro-skip').click();
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker?.controller), { timeout: 30_000 }).toBe(true);
      await waitFor3D(page);
      server.kill();
      await expect.poll(() => fetch(base).then(() => 'up').catch(() => 'down')).toBe('down');

      await page.reload({ waitUntil: 'domcontentloaded' });
      // DOM checks via evaluate: robust in every engine after a worker-served reload
      const hasContinue = () => page.evaluate(() => !!document.querySelector('[data-testid="continue-game"]'));
      await expect.poll(hasContinue, { timeout: 30_000 }).toBe(true);
      await page.evaluate(() => (document.querySelector('[data-testid="continue-game"]') as HTMLButtonElement).click());
      await expect
        .poll(() => page.evaluate(() => !!document.querySelector('[data-testid="world-3d"][data-ready="true"], [data-testid="world-2d"]')), { timeout: 45_000 })
        .toBe(true);
      expect(await page.evaluate(() => !!document.querySelector('[data-testid="hud-money"]'))).toBe(true);
    } finally {
      server.kill();
    }
  });

  test('offers a new version and switches only after saving', async ({ page, context, browserName, baseURL }) => {
    test.skip(browserName === 'firefox', 'service workers are not available in Playwright Firefox');
    test.skip(!!process.env.LIVE_URL, 'simulates a new deployment with the local test server');
    await seedSave(page, saveV2({ lift_capacity: 2 }, 5000));
    await page.goto('./');
    await continueGame(page);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker?.controller), { timeout: 30_000 }).toBe(true);
    const oldCaches = await page.evaluate(() => caches.keys());
    expect(oldCaches.filter((k) => k.startsWith('alpine-empire-'))).toHaveLength(1);

    // "deploy" a new version
    await context.addCookies([{ name: 'ae_sw_rev', value: '2', url: baseURL! }]);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
    await expect(page.getByTestId('update-banner')).toBeVisible({ timeout: 30_000 });
    // nothing switched yet: the page still runs on the old cache
    await Promise.all([page.waitForEvent('load', { timeout: 30_000 }), page.getByTestId('update-apply').click()]);
    await expect(page.getByTestId('continue-game').or(page.getByTestId('hud-money'))).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(async () => (await page.evaluate(() => caches.keys())).filter((k) => k.startsWith('alpine-empire-')).join())
      .toMatch(/-rev2$/);
    const stored = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
    expect(stored).toBeTruthy();
  });
});
