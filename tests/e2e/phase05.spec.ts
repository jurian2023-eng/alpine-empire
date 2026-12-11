import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { continueGame, CURRENT_SAVE_VERSION, makeSave, parseCHF, readMoney, SAVE_KEY, seedSave, SETTINGS_2D, useSettings } from './helpers';

/** Phase 05 – staff, departments, managers, training, Alpine Autopilot, CEO report. */

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));
const LOCAL_040 = readFileSync(resolve(FIXTURES, 'localstorage-save-0.4.0-alpha.json'), 'utf8');

const DEVELOPED = {
  lift_capacity: 5, piste_grooming: 4, snowmaking: 3, ticket_office: 3, kiosk: 4, marketing: 4, parking: 4, chairlift: 2, blue_piste: 2,
  larch_lift: 1, larch_piste: 1, restaurant: 2, rental: 2, ski_school: 1, guesthouse: 1, workshop: 1,
};
const ALL_PERMISSIONS = {
  upgrade_existing: true, hire_staff: true, train_staff: true, maintenance: true, pricing: true, vehicles: true, buildings: true, lifts: true, pistes: true,
};
const MANAGERS = { lift_manager: 1, piste_manager: 1, tech_lead: 1, gastro_lead: 1, hotel_manager: 1, marketing_lead: 1, construction_lead: 1, finance_manager: 1, ceo: 1 };

function saveV5(extra: Record<string, unknown> = {}, management: Record<string, unknown> = {}): Record<string, unknown> {
  return makeSave({
    version: CURRENT_SAVE_VERSION,
    money: 2_000_000,
    reputation: 80,
    upgrades: DEVELOPED,
    stats: { totalVisitors: 600_000, upgradesBought: 40, totalRevenue: 3_000_000 },
    construction: { projects: [] },
    management,
    ...extra,
  });
}

async function dismissReport(page: Page) {
  const close = page.getByTestId('offline-close');
  if (await close.isVisible().catch(() => false)) await close.click();
}

async function openManagement(page: Page, tab: string) {
  if (!(await page.getByTestId('management-panel').isVisible().catch(() => false))) await page.getByTestId('nav-management').click();
  await page.getByTestId(`mgmt-tab-${tab}`).click();
}

async function toggle(page: Page, testId: string) {
  await page.locator('label', { has: page.getByTestId(testId) }).click();
}

test.beforeEach(async ({ context }) => {
  await useSettings(context, SETTINGS_2D);
});

test.describe('staff and departments', () => {
  test('hiring and dismissing extra staff changes headcount, payroll and money', async ({ page }) => {
    await seedSave(page, saveV5({ money: 50_000 }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await openManagement(page, 'staff');
    await expect(page.getByTestId('staff-lift')).toBeVisible();
    const total = Number((await page.getByTestId('staff-total').innerText()).replace(/\D/g, ''));
    const payroll = parseCHF(await page.getByTestId('staff-payroll').innerText());
    await expect(page.getByTestId('staff-extra-lift')).toHaveText('0');
    const before = await readMoney(page);
    await page.getByTestId('hire-lift').click();
    await expect(page.getByTestId('staff-extra-lift')).toHaveText('1');
    await expect(page.getByTestId('staff-total')).toHaveText(String(total + 1));
    expect(parseCHF(await page.getByTestId('staff-payroll').innerText())).toBeGreaterThan(payroll);
    // CHF 600 hire cost (income of a few seconds is far smaller)
    expect(await readMoney(page)).toBeLessThan(before - 300);
    await page.getByTestId('dismiss-lift').click();
    await expect(page.getByTestId('staff-extra-lift')).toHaveText('0');

    await openManagement(page, 'departments');
    await expect(page.getByTestId('department-lifts')).toBeVisible();
  });
});

test.describe('managers and training', () => {
  test('a manager is hired once its condition is met, the CEO stays locked, a seminar starts', async ({ page }) => {
    await seedSave(page, saveV5({ reputation: 40 }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await openManagement(page, 'managers');
    await expect(page.getByTestId('manager-lift_manager')).toBeVisible();
    await page.getByTestId('hire-manager-lift_manager').click();
    await expect(page.getByTestId('manager-level-lift_manager')).toContainText('1');
    // CEO: needs three managers and reputation 60 – the button stays disabled
    await expect(page.getByTestId('manager-unlock-ceo')).toBeVisible();
    await expect(page.getByTestId('hire-manager-ceo')).toBeDisabled();
    // seminar to the next experience level runs by itself
    await page.getByTestId('seminar-lift_manager').click();
    await openManagement(page, 'training');
    await expect(page.getByTestId('training-running')).toContainText('Liftmanager');
  });
});

test.describe('Alpine Autopilot', () => {
  test('off by default; without CEO it cannot be switched on', async ({ page }) => {
    await seedSave(page, saveV5());
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await openManagement(page, 'autopilot');
    await expect(page.getByTestId('autopilot-needs-ceo')).toBeVisible();
    await expect(page.getByTestId('autopilot-enabled')).toBeDisabled();
    await expect(page.getByTestId('autopilot-enabled')).not.toBeChecked();
    // investments are off by default
    for (const p of ['upgrade_existing', 'hire_staff', 'buildings', 'lifts', 'pistes', 'vehicles']) {
      await expect(page.getByTestId(`perm-${p}`)).not.toBeChecked();
    }
    await expect(page.getByTestId('nav-autopilot')).toHaveCount(0);
  });

  test('with CEO: switch on, reserve and budget are shown, decisions appear in the reports', async ({ page }) => {
    await seedSave(page, saveV5({}, { managers: MANAGERS }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await openManagement(page, 'autopilot');
    // permission first: the first decision is due the moment it is switched on
    await toggle(page, 'perm-upgrade_existing');
    await expect(page.getByTestId('perm-upgrade_existing')).toBeChecked();
    await toggle(page, 'autopilot-enabled');
    await expect(page.getByTestId('autopilot-enabled')).toBeChecked();
    await expect(page.getByTestId('nav-autopilot')).toBeVisible();
    await expect(page.getByTestId('autopilot-reserve')).toContainText('CHF');
    await expect(page.getByTestId('autopilot-budget')).toContainText('CHF');
    await expect(page.getByTestId('autopilot-reserve-text')).toBeVisible();
    // the first decision is due right away
    await openManagement(page, 'reports');
    await expect(page.getByTestId('management-log').locator('li').first()).toBeVisible({ timeout: 20_000 });
    // the setting is saved
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('save-now').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.state.management.autopilot.enabled).toBe(true);
    expect(stored.state.management.autopilot.permissions.upgrade_existing).toBe(true);
    expect(stored.state.management.autopilot.permissions.buildings).toBe(false);
  });

  test('offline: the CEO report separates operating result and investments and lists the reasons', async ({ page }) => {
    await seedSave(
      page,
      saveV5({}, { managers: MANAGERS, autopilot: { enabled: true, offline: true, strategy: 'balanced', permissions: ALL_PERMISSIONS, dailyLimit: 1_000_000 } }),
      6 * 3600 * 1000,
    );
    await page.goto('./');
    await continueGame(page);
    const report = page.getByTestId('offline-report');
    await expect(report).toBeVisible();
    await expect(page.getByTestId('offline-net')).toContainText('CHF');
    await expect(page.getByTestId('offline-invested')).toContainText('CHF');
    expect(parseCHF((await page.getByTestId('offline-invested').innerText()).replace(/^[^C]*/, ''))).toBeGreaterThan(0);
    await expect(page.getByTestId('offline-balance')).toBeVisible();
    await expect(page.getByTestId('offline-decisions').locator('li').first()).toBeVisible();
    await page.getByTestId('offline-all-decisions').click();
    await expect(page.getByTestId('management-panel')).toBeVisible();
    await expect(page.getByTestId('management-log')).toContainText('während der Abwesenheit');
  });

  test('offline without the offline permission: no automatic decisions while away', async ({ page }) => {
    await seedSave(
      page,
      saveV5({}, { managers: MANAGERS, autopilot: { enabled: true, offline: false, strategy: 'balanced', permissions: ALL_PERMISSIONS, dailyLimit: 1_000_000 } }),
      6 * 3600 * 1000,
    );
    await page.goto('./');
    await continueGame(page);
    await expect(page.getByTestId('offline-report')).toBeVisible();
    await expect(page.getByTestId('offline-decisions')).toHaveCount(0);
    await expect(page.getByTestId('offline-invested')).toHaveCount(0);
  });
});

test.describe('saves from 0.4.0-alpha', () => {
  test('the real localStorage save of 0.4.0-alpha loads with management defaults and is stored in the current version', async ({ page }) => {
    const original = JSON.parse(LOCAL_040);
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
    await openManagement(page, 'autopilot');
    await expect(page.getByTestId('autopilot-enabled')).not.toBeChecked();
    await openManagement(page, 'staff');
    await expect(page.getByTestId('staff-extra-lift')).toHaveText('0');
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('save-now').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.version).toBe(CURRENT_SAVE_VERSION);
    // levels kept (the restaurant under construction may have been completed meanwhile)
    for (const [id, level] of Object.entries(original.state.upgrades as Record<string, number>)) expect(stored.state.upgrades[id]).toBeGreaterThanOrEqual(level);
    expect(stored.state.money).toBeGreaterThanOrEqual(original.state.money);
    expect(stored.state.management.autopilot.enabled).toBe(false);
  });
});

test.describe('mobile management menu', () => {
  test('six navigation tabs and all management sections fit without clipping', async ({ page }) => {
    await seedSave(page, saveV5({}, { managers: MANAGERS }));
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    const navOverflow = await page.locator('.nav').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(navOverflow).toBeLessThanOrEqual(1);
    for (const tab of ['nav-resort', 'nav-construct', 'nav-build', 'nav-management', 'nav-finance', 'nav-settings']) {
      const box = (await page.getByTestId(tab).boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    for (const tab of ['staff', 'departments', 'managers', 'training', 'autopilot', 'reports']) {
      await openManagement(page, tab);
      const overflow = await page.locator('.panel-body').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      const cut = await page.locator('.mgmt-facts dd, .fin-summary__value, .segmented button').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
      expect(cut).toBe(0);
      // summary figures stay on at most two lines (no letter-by-letter wrapping)
      const tall = await page.locator('.mgmt-summary .fin-summary__value').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 2.6 * parseFloat(getComputedStyle(e).fontSize)).length);
      expect(tall).toBe(0);
    }
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(pageOverflow).toBeLessThanOrEqual(0);
  });
});
