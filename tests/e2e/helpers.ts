import { expect, type BrowserContext, type Page } from '@playwright/test';

export const SAVE_KEY = 'alpine-empire.save';

/** Parses "CHF 1'234" / "CHF 1.23 Mio." into a number. */
export function parseCHF(text: string): number {
  const t = text.replace(/[’']/g, '').replace('CHF', '').replace('−', '-').trim();
  if (t.endsWith('Mio.')) return parseFloat(t) * 1e6;
  return parseFloat(t);
}

export async function readMoney(page: Page): Promise<number> {
  const text = await page.getByTestId('hud-money').locator('.hud__money-value').innerText();
  return parseCHF(text);
}

/** Fresh game: title → intro (skipped) → playing. */
export async function startNewGame(page: Page): Promise<void> {
  await page.goto('./');
  await page.getByTestId('start-game').click();
  await page.getByTestId('intro-skip').click();
  await expect(page.getByTestId('hud-money')).toBeVisible();
}

export async function continueGame(page: Page): Promise<void> {
  await page.getByTestId('continue-game').click();
  await expect(page.getByTestId('hud-money')).toBeVisible();
}

/** A bare (legacy-format) save – exercises the migration/normalisation path too. */
export function makeSave(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 1,
    createdAt: Date.now() - 86_400_000,
    lastTickAt: Date.now(),
    simTime: 1000,
    money: 1000,
    reputation: 50,
    snowDepth: 55,
    upgrades: { lift_capacity: 1 },
    stats: {},
    tutorial: { introSeen: true, firstUpgradeDone: true },
    ...overrides,
  };
}

/** Seeds localStorage once before the app boots (not on later reloads). */
export async function seedSave(page: Page, save: Record<string, unknown>, lastTickOffsetMs = 0): Promise<void> {
  await page.addInitScript(
    ({ key, save, offset }) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem(key, JSON.stringify({ ...save, lastTickAt: Date.now() - offset }));
    },
    { key: SAVE_KEY, save, offset: lastTickOffsetMs },
  );
}

/**
 * Stores settings before the app boots. Tests that exercise saving and tab
 * coordination use the 2D view so that slow software-WebGL runners (CI)
 * do not starve the second page.
 */
export async function useSettings(target: Page | BrowserContext, settings: Record<string, unknown>): Promise<void> {
  await target.addInitScript((value) => {
    localStorage.setItem('alpine-empire.settings', JSON.stringify(value));
  }, settings);
}

export const SETTINGS_2D = { quality: 'low', render3d: false, snowEffects: false, batterySaver: false, showFps: false, dayNight: 'cycle' };
