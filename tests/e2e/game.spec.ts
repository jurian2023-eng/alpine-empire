import { expect, test } from '@playwright/test';
import { continueGame, makeSave, parseCHF, readMoney, SAVE_KEY, seedSave, SETTINGS_2D, startNewGame, useSettings } from './helpers';

test.describe('first start', () => {
  test('shows title screen and intro, then the playable resort', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await expect(page.getByRole('heading', { name: /ALPINE/ })).toBeVisible();
    await page.getByTestId('start-game').click();
    // three intro steps
    await expect(page.getByRole('dialog')).toContainText('Willkommen');
    await page.getByTestId('intro-next').click();
    await page.getByTestId('intro-next').click();
    await page.getByTestId('intro-next').click();
    await expect(page.getByTestId('build-panel')).toBeVisible();
    await expect(page.getByTestId('upgrade-lift_capacity')).toHaveClass(/has-tutorial/);
    const money = await readMoney(page);
    expect(money).toBeGreaterThanOrEqual(600);
    expect(money).toBeLessThan(700);
  });
});

test.describe('economy', () => {
  test('earns money automatically over time', async ({ page }) => {
    await startNewGame(page);
    const before = await readMoney(page);
    await page.waitForTimeout(3500);
    const after = await readMoney(page);
    expect(after).toBeGreaterThan(before);
    await expect(page.getByTestId('hud-net')).toContainText('+CHF');
  });

  test('buying an upgrade raises level, capacity and deducts money', async ({ page }) => {
    await startNewGame(page);
    const capacityBefore = parseCHF(await page.getByTestId('hud-capacity').locator('.kpi__value').innerText());
    const moneyBefore = await readMoney(page);
    await page.getByTestId('buy-lift_capacity').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('1');
    const moneyAfter = await readMoney(page);
    expect(moneyBefore - moneyAfter).toBeGreaterThan(400);
    const capacityAfter = parseCHF(await page.getByTestId('hud-capacity').locator('.kpi__value').innerText());
    expect(capacityAfter).toBeGreaterThan(capacityBefore);
    await expect(page.getByTestId('upgrade-lift_capacity')).not.toHaveClass(/has-tutorial/);
  });

  test('insufficient funds disables the purchase', async ({ page }) => {
    await seedSave(page, makeSave({ money: 20 }));
    await page.goto('./');
    await continueGame(page);
    await page.getByTestId('nav-build').click();
    const button = page.getByTestId('buy-lift_capacity');
    await expect(button).toBeDisabled();
    await expect(button).toContainText('Fehlen');
    await expect(page.getByTestId('upgrade-snowmaking')).toHaveAttribute('data-status', 'locked');
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('1');
  });
});

test.describe('persistence', () => {
  test('restores the game after a browser reload', async ({ page }) => {
    await startNewGame(page);
    await page.getByTestId('buy-lift_capacity').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('1');
    await page.reload();
    await expect(page.getByTestId('continue-game')).toBeVisible();
    await continueGame(page);
    await page.getByTestId('nav-build').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('1');
  });

  test('credits offline progress once and never twice', async ({ page }) => {
    await seedSave(page, makeSave({ money: 1000 }), 2 * 3600 * 1000);
    await page.goto('./');
    await continueGame(page);
    const report = page.getByTestId('offline-report');
    await expect(report).toBeVisible();
    await expect(page.getByTestId('offline-elapsed')).toContainText('2 Std.');
    const net = parseCHF((await page.getByTestId('offline-net').innerText()).replace('+', ''));
    expect(net).toBeGreaterThan(10_000);
    await page.getByTestId('offline-close').click();
    const money = await readMoney(page);
    expect(money).toBeGreaterThan(1000 + net * 0.95);

    // reload: no second report, no second credit
    await page.reload();
    await continueGame(page);
    await expect(page.getByTestId('offline-report')).toHaveCount(0);
    const moneyAfterReload = await readMoney(page);
    expect(moneyAfterReload).toBeLessThan(money + net * 0.5);
  });

  test('ignores a save timestamp from the future (clock moved back)', async ({ page }) => {
    await seedSave(page, makeSave({ money: 5000 }), -6 * 3600 * 1000);
    await page.goto('./');
    await continueGame(page);
    await expect(page.getByTestId('offline-report')).toHaveCount(0);
    expect(await readMoney(page)).toBeLessThan(5100);
  });

  test('recovers from a corrupt save via the backup', async ({ page }) => {
    await page.addInitScript(
      ({ key, backup }) => {
        if (sessionStorage.getItem('__seeded')) return;
        sessionStorage.setItem('__seeded', '1');
        localStorage.setItem(key, '{"format":"alpine-empire-save","broken');
        localStorage.setItem(key + '.backup', JSON.stringify({ ...backup, lastTickAt: Date.now() }));
      },
      { key: SAVE_KEY, backup: makeSave({ upgrades: { lift_capacity: 3 } }) },
    );
    await page.goto('./');
    await expect(page.locator('.toast')).toContainText(/Sicherung/);
    await continueGame(page);
    await page.getByTestId('nav-build').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('3');
    // the corrupt original is preserved for diagnosis
    const corrupt = await page.evaluate((key) => localStorage.getItem(key + '.corrupt'), SAVE_KEY);
    expect(corrupt).toContain('broken');
  });

  test('pauses a second tab to prevent double progress', async ({ page, context }) => {
    await useSettings(context, SETTINGS_2D);
    await startNewGame(page);
    const second = await context.newPage();
    await second.goto('./');
    await second.getByTestId('continue-game').click();
    await expect(page.getByRole('dialog')).toContainText('anderen Fenster');
  });

  test('a tab still on the title screen follows other tabs instead of pausing', async ({ page, context }) => {
    await useSettings(context, SETTINGS_2D);
    await startNewGame(page);
    const second = await context.newPage();
    await second.goto('./');
    await expect(second.getByTestId('continue-game')).toBeVisible();
    // another tab writes the save while the second one is still on the title screen
    await page.evaluate((key) => {
      const save = JSON.parse(localStorage.getItem(key) ?? '{}');
      localStorage.setItem(key, JSON.stringify({ ...save, sessionId: 'other-tab' }));
    }, SAVE_KEY);
    await second.waitForTimeout(500);
    await expect(second.getByRole('dialog')).toHaveCount(0);
    await second.getByTestId('continue-game').click();
    await expect(second.getByTestId('hud-money')).toBeVisible();
    await expect(second.getByText('In einem anderen Fenster aktiv')).toHaveCount(0);
  });
});

test.describe('settings and fallback', () => {
  test('2D fallback view keeps the game playable', async ({ page }) => {
    await startNewGame(page);
    await page.getByTestId('nav-settings').click();
    await page.locator('label', { has: page.getByTestId('toggle-3d') }).click();
    await expect(page.getByTestId('world-2d')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.getByTestId('nav-build').click();
    await page.getByTestId('buy-lift_capacity').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('1');
  });

  test('falls back to 2D when WebGL is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      const proto = HTMLCanvasElement.prototype as unknown as { getContext: (this: HTMLCanvasElement, type: string, ...args: unknown[]) => unknown };
      const original = proto.getContext;
      proto.getContext = function (type: string, ...args: unknown[]) {
        if (type.startsWith('webgl')) return null;
        return original.call(this, type, ...args);
      };
    });
    await startNewGame(page);
    await expect(page.getByTestId('world-2d')).toBeVisible();
    await expect(page.locator('.world__notice')).toContainText('WebGL');
  });

  test('renders the 3D world with animated skiers', async ({ page }) => {
    await startNewGame(page);
    await expect(page.locator('[data-testid="world-3d"][data-ready="true"], [data-testid="world-2d"]')).toBeVisible({ timeout: 45_000 });
    test.skip(await page.getByTestId('world-2d').isVisible(), 'no WebGL 2 in this browser (2D fallback active)');
    await expect(page.getByTestId('world-3d')).toHaveAttribute('data-ready', 'true');
    await page.waitForTimeout(1500);
    const info = (await page.evaluate(() => (window as unknown as { __alpineDebug?: () => unknown }).__alpineDebug?.())) as { frames: number; skiers: number; bars: number };
    expect(info.frames).toBeGreaterThan(10);
    expect(info.skiers).toBeGreaterThan(5);
    expect(info.bars).toBeGreaterThanOrEqual(10);
  });

  test('graphics quality can be switched', async ({ page }) => {
    await startNewGame(page);
    await expect(page.locator('[data-testid="world-3d"][data-ready="true"], [data-testid="world-2d"]')).toBeVisible({ timeout: 45_000 });
    test.skip(await page.getByTestId('world-2d').isVisible(), 'no WebGL 2 in this browser (2D fallback active)');
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('quality-low').click();
    await expect(page.getByTestId('quality-low')).toHaveAttribute('aria-checked', 'true');
    // rebuilding the scene takes a while with software WebGL (CI)
    await expect(page.getByTestId('world-3d')).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
    const stored = await page.evaluate(() => localStorage.getItem('alpine-empire.settings'));
    expect(stored).toContain('"quality":"low"');
  });

  test('reset requires confirmation', async ({ page }) => {
    await startNewGame(page);
    await page.getByTestId('buy-lift_capacity').click();
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('reset-game').click();
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await page.getByTestId('nav-build').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('1');
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('reset-game').click();
    await page.getByRole('button', { name: 'Endgültig zurücksetzen' }).click();
    await page.getByTestId('intro-skip').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('0');
  });

  test('exports and imports a save file', async ({ page }) => {
    await startNewGame(page);
    await page.getByTestId('buy-lift_capacity').click();
    await page.getByTestId('nav-settings').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-save').click()]);
    expect(download.suggestedFilename()).toMatch(/^alpine-empire-.*\.json$/);
    const path = await download.path();
    // modify state, then import the exported file again
    await page.getByTestId('reset-game').click();
    await page.getByRole('button', { name: 'Endgültig zurücksetzen' }).click();
    await page.getByTestId('intro-skip').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('0');
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('import-file').setInputFiles(path);
    await page.getByRole('dialog').getByRole('button', { name: 'Importieren' }).click();
    await page.getByTestId('nav-build').click();
    await expect(page.getByTestId('level-lift_capacity')).toHaveText('1');
  });
});

test.describe('responsive layout', () => {
  test('HUD, navigation and panels fit the viewport', async ({ page }, testInfo) => {
    await startNewGame(page);
    const vp = page.viewportSize();
    if (!vp) throw new Error('no viewport');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    for (const id of ['hud-money', 'hud-net', 'hud-visitors', 'hud-capacity', 'hud-snow', 'hud-reputation']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    // measure the resting position, not a frame of the slide-in animation
    await page.getByTestId('panel').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const panel = await page.getByTestId('panel').boundingBox();
    const nav = await page.locator('.nav').boundingBox();
    expect(panel && nav).toBeTruthy();
    if (panel && nav) {
      expect(panel.x).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.width).toBeLessThanOrEqual(vp.width + 1);
      expect(nav.y + nav.height).toBeLessThanOrEqual(vp.height + 1);
      // the panel must not cover the navigation
      const overlapsNav = panel.y + panel.height > nav.y + 2 && panel.x < nav.x + nav.width && panel.x + panel.width > nav.x;
      expect(overlapsNav).toBe(false);
    }
    await page.screenshot({ path: testInfo.outputPath(`build-${testInfo.project.name}.png`), timeout: 15_000 }).catch(() => undefined);
    await page.getByTestId('panel-close').click();
    await page.waitForTimeout(800);
    // diagnostic picture only – may be slow with software WebGL, never fails the test
    await page.screenshot({ path: testInfo.outputPath(`world-${testInfo.project.name}.png`), timeout: 15_000 }).catch(() => undefined);
  });
});
