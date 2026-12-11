import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { continueGame, CURRENT_SAVE_VERSION, expectLevel, makeSave, readMoney, SAVE_KEY, seedSave, SETTINGS_2D, useSettings } from './helpers';

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));
const LOCAL_030 = readFileSync(resolve(FIXTURES, 'localstorage-save-0.3.0-alpha.json'), 'utf8');

/** Phase 04 – build menu, construction projects, fleet, milestones, build sites in the world. */

const EARLY = { lift_capacity: 3, piste_grooming: 2, kiosk: 2, marketing: 1, parking: 2, chairlift: 1, blue_piste: 1, restaurant: 1, rental: 1 };

function saveV4(upgrades: Record<string, number>, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return makeSave({ version: CURRENT_SAVE_VERSION, money: 80_000, reputation: 72, upgrades, stats: { totalVisitors: 300_000 }, construction: { projects: [] }, ...extra });
}

async function dismissReport(page: Page) {
  const close = page.getByTestId('offline-close');
  if (await close.isVisible().catch(() => false)) await close.click();
}

test.beforeEach(async ({ context }) => {
  await useSettings(context, SETTINGS_2D);
});

test.describe('build menu', () => {
  test('sites by category, ordering a building, project progress, fleet and goals', async ({ page }) => {
    await seedSave(page, saveV4(EARLY));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await page.getByTestId('nav-construct').click();
    await expect(page.getByTestId('construct-panel')).toBeVisible();

    // categories filter the sites
    await page.getByTestId('group-lodging').click();
    await expect(page.getByTestId('upgrade-guesthouse')).toBeVisible();
    await expect(page.getByTestId('upgrade-hotel')).toBeVisible();
    await expect(page.getByTestId('upgrade-chairlift')).toHaveCount(0);
    await expect(page.getByTestId('site-hotel')).toHaveText('Gesperrt');
    await expect(page.getByTestId('upgrade-hotel')).toContainText('Freischaltung');

    await page.getByTestId('group-gastronomy').click();
    await expect(page.getByTestId('site-restaurant')).toHaveText('In Betrieb');
    await expect(page.getByTestId('upgrade-panorama_restaurant')).toHaveAttribute('data-status', 'locked');

    // ordering a new building: paid now, shown as a project
    await page.getByTestId('group-all').click();
    const card = page.getByTestId('upgrade-mountain_hut');
    await expect(card).toHaveAttribute('data-status', 'available');
    await expect(page.getByTestId('site-mountain_hut')).toHaveText('Verfügbar');
    const before = await readMoney(page);
    await page.getByTestId('buy-mountain_hut').click();
    await expect(card).toHaveAttribute('data-status', 'in_construction');
    await expect(page.getByTestId('project-mountain_hut')).toContainText('Noch');
    expect(await readMoney(page)).toBeLessThan(before - 10_000);
    await expect(page.getByTestId('nav-projects')).toHaveText('1');
    await expect(page.getByTestId('crew-line')).toContainText('1 von 2 frei');

    await page.getByTestId('construct-tab-projects').click();
    await expect(page.getByTestId('proj-mountain_hut')).toHaveAttribute('data-status', 'building');
    await expect(page.getByTestId('proj-mountain_hut')).toContainText('Neubau');

    // fleet: slots, coverage and vehicle cards
    await page.getByTestId('construct-tab-fleet').click();
    await expect(page.getByTestId('fleet-summary')).toBeVisible();
    await expect(page.getByTestId('fleet-vehicles')).toContainText('Plätzen');
    await expect(page.getByTestId('upgrade-groomer_compact')).toBeVisible();
    await expect(page.getByTestId('buy-groomer_compact')).toContainText('Bestellen');

    // goals: reached and open milestones
    await page.getByTestId('construct-tab-goals').click();
    await expect(page.getByTestId('goal-first_chairlift')).toHaveAttribute('data-reached', 'true');
    await expect(page.getByTestId('goal-first_gondola')).toHaveAttribute('data-reached', 'false');

    // Ausbau holds only the instant upgrades
    await page.getByTestId('nav-build').click();
    await expect(page.getByTestId('upgrade-lift_capacity')).toBeVisible();
    await expect(page.getByTestId('upgrade-chairlift')).toHaveCount(0);

    // the order survives a reload (saved immediately)
    await page.reload();
    await continueGame(page);
    await dismissReport(page);
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.version).toBe(CURRENT_SAVE_VERSION);
    expect(stored.state.construction.projects.map((p: { id: string }) => p.id)).toContain('mountain_hut');
  });

  test('a third order waits for a crew; a full fleet hall blocks vehicles', async ({ page }) => {
    await seedSave(page, saveV4({ ...EARLY, groomer_compact: 2 }, { money: 500_000 }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await page.getByTestId('nav-construct').click();
    for (const id of ['mountain_hut', 'ski_school', 'souvenir_shop']) await page.getByTestId(`buy-${id}`).click();
    await expect(page.getByTestId('site-souvenir_shop')).toHaveText('Geplant');
    await expect(page.getByTestId('project-souvenir_shop')).toContainText('wartet auf einen Bautrupp');
    await page.getByTestId('construct-tab-fleet').click();
    await expect(page.getByTestId('upgrade-groomer_winch')).toHaveAttribute('data-status', /no_slot|locked/);
    await expect(page.getByTestId('upgrade-snowmobile')).toHaveAttribute('data-status', 'no_slot');
    await expect(page.getByTestId('hint-snowmobile')).toContainText('Fahrzeughalle');
  });
});

test.describe('build sites in the world', () => {
  test('tapping a free plot shows cost, build time and orders the building', async ({ page }) => {
    await seedSave(page, saveV4(EARLY));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await page.getByTestId('fallback-ski_school').click();
    const sheet = page.getByTestId('facility-sheet');
    await expect(sheet).toHaveAttribute('data-facility', 'ski_school');
    await expect(page.getByTestId('sheet-site')).toHaveText('Verfügbar');
    await expect(page.getByTestId('sheet-plot')).toContainText('Bauzeit');
    await expect(page.getByTestId('sheet-buy')).toBeEnabled();
    await page.getByTestId('sheet-buy').click();
    await expect(page.getByTestId('sheet-project')).toBeVisible();
    await expect(page.getByTestId('sheet-site')).toHaveText('Im Bau');
    await page.getByTestId('sheet-menu').click();
    await expect(page.getByTestId('construct-panel')).toBeVisible();
    await expect(page.getByTestId('proj-ski_school')).toBeVisible();
  });

  test('a locked plot names its unlock conditions', async ({ page }) => {
    await seedSave(page, saveV4(EARLY));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await page.getByTestId('fallback-hotel').click();
    await expect(page.getByTestId('sheet-site')).toHaveText('Gesperrt');
    await expect(page.getByTestId('facility-sheet')).toContainText('Freischaltung');
    await expect(page.getByTestId('sheet-buy')).toBeDisabled();
  });
});

test.describe('mobile build menu', () => {
  test('tabs, chips and cards fit without clipping', async ({ page }) => {
    await seedSave(page, saveV4(EARLY, { construction: { projects: [{ id: 'larch_lift', toLevel: 1, cost: 38_000, duration: 600, progress: 300 }] } }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    // five navigation tabs fit next to each other
    const navOverflow = await page.locator('.nav').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(navOverflow).toBeLessThanOrEqual(1);
    const navBox = (await page.locator('.nav').boundingBox())!;
    expect(navBox.x).toBeGreaterThanOrEqual(0);
    expect(navBox.x + navBox.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    for (const tab of ['nav-resort', 'nav-construct', 'nav-build', 'nav-finance', 'nav-settings']) {
      const box = (await page.getByTestId(tab).boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(56);
    }
    await page.getByTestId('nav-construct').click();
    for (const tab of ['sites', 'projects', 'fleet', 'goals']) {
      await page.getByTestId(`construct-tab-${tab}`).click();
      const overflow = await page.locator('.panel-body').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      const tabsOverflow = await page.locator('.seg').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(tabsOverflow).toBeLessThanOrEqual(1);
      // no tab label is cut off
      const cut = await page.locator('.seg__btn').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
      expect(cut).toBe(0);
    }
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(pageOverflow).toBeLessThanOrEqual(0);
  });
});

test.describe('saves from 0.3.0-alpha', () => {
  test('the real localStorage save of 0.3.0-alpha loads, keeps its progress and is stored in the current version', async ({ page }) => {
    const original = JSON.parse(LOCAL_030);
    await page.addInitScript(
      ({ key, text }) => {
        if (sessionStorage.getItem('__seeded')) return;
        sessionStorage.setItem('__seeded', '1');
        localStorage.setItem(key, text);
      },
      { key: SAVE_KEY, text: LOCAL_030 },
    );
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    for (const [id, level] of Object.entries(original.state.upgrades as Record<string, number>)) await expectLevel(page, id, level);
    await expectLevel(page, 'gondola', 0);
    await page.getByTestId('construct-tab-goals').click();
    await expect(page.getByTestId('goal-first_chairlift')).toHaveAttribute('data-reached', 'true');
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('save-now').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.version).toBe(CURRENT_SAVE_VERSION);
    expect(stored.state.pricing.ticketFactor).toBe(original.state.pricing.ticketFactor);
    expect(stored.state.upgrades).toMatchObject(original.state.upgrades);
    expect(stored.state.money).toBeGreaterThanOrEqual(original.state.money);
  });

  test('the export file of 0.3.0-alpha can be imported', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('start-game').click();
    await page.getByTestId('intro-skip').click();
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('import-file').setInputFiles(resolve(FIXTURES, 'export-0.3.0-alpha.json'));
    await page.getByRole('dialog').getByRole('button', { name: 'Importieren' }).click();
    await dismissReport(page);
    await expectLevel(page, 'chairlift', 3);
    await expectLevel(page, 'lift_capacity', 6);
  });
});
