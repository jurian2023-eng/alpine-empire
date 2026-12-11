import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { continueGame, CURRENT_SAVE_VERSION, makeSave, readMoney, SAVE_KEY, seedSave, SETTINGS_2D, useSettings } from './helpers';

/** Phase 06 – calendar, weather, forecast, seasons, summer offers, events, update from 0.5.0. */

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));
const LOCAL_050 = readFileSync(resolve(FIXTURES, 'localstorage-save-0.5.0-alpha.json'), 'utf8');

/** One game day in simulated seconds (42-day year, 360 game days). */
const DAY = (42 * 24 * 3600) / 360;
const SIM = 3_000_000;

const DEVELOPED = {
  lift_capacity: 5, piste_grooming: 4, snowmaking: 3, ticket_office: 3, kiosk: 4, marketing: 4, parking: 4, chairlift: 2, blue_piste: 2,
  larch_lift: 1, larch_piste: 1, restaurant: 2, rental: 2, ski_school: 1, guesthouse: 1, workshop: 1,
};

/** A v6 save on a given game day (0 = 1 December) with the given snow per zone. */
function saveOnDay(day: number, snow: [number, number, number], upgrades: Record<string, number> = {}, extra: Record<string, unknown> = {}) {
  return makeSave({
    version: CURRENT_SAVE_VERSION,
    simTime: SIM,
    money: 500_000,
    reputation: 75,
    upgrades: { ...DEVELOPED, ...upgrades },
    construction: { projects: [] },
    world: { seed: 4242, epoch: SIM - day * DAY - DAY * 0.3, snow, events: { planned: [], last: {}, held: 0 } },
    ...extra,
  });
}

async function dismissReport(page: Page) {
  const close = page.getByTestId('offline-close');
  if (await close.isVisible().catch(() => false)) await close.click();
}

async function openWeather(page: Page) {
  await page.getByTestId('weather-chip').click();
  await expect(page.getByTestId('weather-panel')).toBeVisible();
}

test.beforeEach(async ({ context }) => {
  await useSettings(context, SETTINGS_2D);
});

test.describe('weather and season panel', () => {
  test('chip opens a panel with date, today, snow per zone, a 3-day forecast, the year and events', async ({ page }) => {
    await seedSave(page, saveOnDay(40, [60, 80, 100]));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await expect(page.getByTestId('weather-chip')).toContainText('Jan');
    await openWeather(page);
    await expect(page.getByTestId('weather-date')).toContainText('Januar');
    await expect(page.getByTestId('weather-today')).toContainText('Winter');
    await expect(page.getByTestId('weather-zone-valley')).toContainText('befahrbar');
    await expect(page.getByTestId('weather-forecast').locator('.wx__day')).toHaveCount(3);
    await expect(page.getByTestId('weather-year').locator('.wx__month')).toHaveCount(12);
    await expect(page.getByTestId('event-ski_race')).toBeVisible();
    // the panel fits on the screen (phones included)
    const box = (await page.getByTestId('weather-panel').boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
    expect(box.y).toBeGreaterThanOrEqual(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByTestId('weather-close').click();
    await expect(page.getByTestId('weather-panel')).toHaveCount(0);
  });

  test('a weather station extends the forecast (9 days at level 3)', async ({ page }) => {
    await seedSave(page, saveOnDay(40, [60, 80, 100], { weather_station: 3, gondola: 1 }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await openWeather(page);
    await expect(page.getByTestId('weather-forecast').locator('.wx__day')).toHaveCount(9);
  });

  test('summer: snow-free pistes, summer offers in their own build group', async ({ page }) => {
    await seedSave(page, saveOnDay(215, [0, 0, 0], { hiking_trails: 2 }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await expect(page.getByTestId('weather-chip')).toContainText('Jul');
    await openWeather(page);
    await expect(page.getByTestId('weather-today')).toContainText('Sommer');
    await expect(page.getByTestId('weather-zone-valley')).toContainText('schneefrei');
    await page.getByTestId('weather-close').click();
    await page.getByTestId('nav-construct').click();
    await page.getByTestId('construct-tab-sites').click();
    await page.getByTestId('group-summer').click();
    await expect(page.getByTestId('upgrade-hiking_trails')).toBeVisible();
    await expect(page.getByTestId('upgrade-bike_trails')).toBeVisible();
    await expect(page.getByTestId('upgrade-restaurant')).toHaveCount(0);
    await page.getByTestId('group-safety').click();
    await expect(page.getByTestId('upgrade-weather_station')).toBeVisible();
  });
});

test.describe('events', () => {
  test('a Christmas market is planned in December, paid once and shown as planned', async ({ page }) => {
    await seedSave(page, saveOnDay(3, [40, 60, 80], {}, { money: 100_000 }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await openWeather(page);
    const before = await readMoney(page);
    await page.getByTestId('plan-christmas_market').click();
    await expect(page.getByTestId('weather-planned')).toContainText('Weihnachtsmarkt');
    await expect(page.getByTestId('plan-christmas_market')).toBeDisabled();
    expect(await readMoney(page)).toBeLessThan(before - 15_000);
    // summer events are not available in winter
    await expect(page.getByTestId('plan-bike_race')).toBeDisabled();
  });
});

test.describe('season look preference', () => {
  test('«Jahreszeiten darstellen» is on by default and can be switched off (stored)', async ({ page }) => {
    await seedSave(page, saveOnDay(215, [0, 0, 0]));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await page.getByTestId('nav-settings').click();
    await expect(page.getByTestId('toggle-seasons')).toBeChecked();
    await page.locator('label', { has: page.getByTestId('toggle-seasons') }).click();
    await expect(page.getByTestId('toggle-seasons')).not.toBeChecked();
    const settings = await page.evaluate(() => JSON.parse(localStorage.getItem('alpine-empire.settings') ?? '{}'));
    expect(settings.seasonLook).toBe('winter');
  });
});

test.describe('saves from 0.5.0-alpha', () => {
  test('the real localStorage save of 0.5.0-alpha gets a calendar and is stored as v6', async ({ page }) => {
    const original = JSON.parse(LOCAL_050);
    await page.addInitScript(
      ({ key, value }) => {
        if (sessionStorage.getItem('__seeded')) return;
        sessionStorage.setItem('__seeded', '1');
        localStorage.setItem(key, value);
      },
      { key: SAVE_KEY, value: JSON.stringify(original) },
    );
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    // the calendar starts in the main winter season (from 16 December; the 0.5.0 resort was a winter resort)
    await expect(page.getByTestId('weather-chip')).toContainText('Dez');
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('save-now').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.version).toBe(CURRENT_SAVE_VERSION);
    for (const [id, level] of Object.entries(original.state.upgrades as Record<string, number>)) expect(stored.state.upgrades[id]).toBeGreaterThanOrEqual(level);
    expect(stored.state.money).toBeGreaterThanOrEqual(original.state.money);
    expect(typeof stored.state.world.seed).toBe('number');
    expect(stored.state.world.snow).toHaveLength(3);
    // no new permission is switched on silently
    expect(stored.state.management.autopilot.permissions.events ?? false).toBe(false);
    expect(stored.state.management.autopilot.permissions.safety ?? false).toBe(false);
    expect(stored.state.management.autopilot.permissions.summer_offers ?? false).toBe(false);
  });
});
