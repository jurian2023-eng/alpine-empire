import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type BrowserContextOptions } from '@playwright/test';
import { readMoney } from './helpers';

/**
 * Checks against a *published* build (GitHub Pages). Only active with
 * LIVE_URL=https://…/alpine-empire/ – the regular suite tests dist/ locally.
 */
const LIVE_URL = process.env.LIVE_URL;
const GPU_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

test.describe('published build', () => {
  test.skip(!LIVE_URL, 'set LIVE_URL to test a published build');

  test('loads every resource without errors and starts the game', async ({ page }) => {
    const failed: string[] = [];
    const errors: string[] = [];
    page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
    page.on('response', (r) => {
      if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
    });
    page.on('pageerror', (e) => errors.push(e.message));
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations++;
    });
    const response = await page.goto('./');
    expect(response?.status()).toBe(200);
    await page.getByTestId('start-game').click();
    await page.getByTestId('intro-skip').click();
    await expect(page.getByTestId('hud-money')).toBeVisible();
    await expect(page.locator('[data-testid="world-3d"][data-ready="true"], [data-testid="world-2d"]')).toBeVisible({ timeout: 45_000 });
    const manifest = await page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
      return href ? ((await (await fetch(href)).json()) as { start_url: string; scope: string; display: string }) : null;
    });
    expect(manifest).toMatchObject({ start_url: './', scope: './' });
    // first visit: the service worker installs silently – no update hint, no reload
    await page.waitForTimeout(4000);
    await expect(page.getByTestId('update-banner')).toHaveCount(0);
    expect(navigations).toBe(1);
    expect(failed, failed.join('\n')).toEqual([]);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('starts offline after the first visit (network cut off completely)', async ({ playwright, browserName }, testInfo) => {
    test.skip(browserName === 'firefox', 'service workers are not available in Playwright Firefox');
    test.setTimeout(180_000);
    const use = testInfo.project.use;
    const contextOptions: BrowserContextOptions = {
      viewport: use.viewport,
      userAgent: use.userAgent,
      deviceScaleFactor: use.deviceScaleFactor,
      isMobile: use.isMobile,
      hasTouch: use.hasTouch,
    };
    const args = browserName === 'chromium' && !process.env.PW_EXTRA ? GPU_ARGS : [];
    const dir = mkdtempSync(join(tmpdir(), 'ae-live-'));
    try {
      // 1st visit, online: the service worker caches the app
      const online = await playwright[browserName].launchPersistentContext(dir, { ...contextOptions, args });
      const page = online.pages()[0] ?? (await online.newPage());
      await page.goto(LIVE_URL!);
      await page.getByTestId('start-game').click();
      await page.getByTestId('intro-skip').click();
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker?.controller), { timeout: 60_000 }).toBe(true);
      await expect(page.locator('[data-testid="world-3d"][data-ready="true"], [data-testid="world-2d"]')).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(2500); // let the 3D chunk land in the cache
      const moneyBefore = await readMoney(page);
      await online.close();

      // 2nd start: every request goes to a dead proxy – no network at all
      const offline = await playwright[browserName].launchPersistentContext(dir, { ...contextOptions, args, proxy: { server: 'http://127.0.0.1:9' } });
      const page2 = offline.pages()[0] ?? (await offline.newPage());
      const netDown = await page2
        .request.get('https://example.com/', { timeout: 5000 })
        .then(() => false)
        .catch(() => true);
      expect(netDown).toBe(true);
      await page2.goto(LIVE_URL!, { waitUntil: 'domcontentloaded' });
      const hasContinue = () => page2.evaluate(() => !!document.querySelector('[data-testid="continue-game"]'));
      await expect.poll(hasContinue, { timeout: 30_000 }).toBe(true);
      await page2.evaluate(() => (document.querySelector('[data-testid="continue-game"]') as HTMLButtonElement).click());
      await expect
        .poll(() => page2.evaluate(() => !!document.querySelector('[data-testid="world-3d"][data-ready="true"], [data-testid="world-2d"]')), { timeout: 60_000 })
        .toBe(true);
      // the save survived the restart and keeps earning
      await expect.poll(() => readMoney(page2), { timeout: 15_000 }).toBeGreaterThan(moneyBefore);
      await offline.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
