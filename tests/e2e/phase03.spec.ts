import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { continueGame, CURRENT_SAVE_VERSION, expectLevel, makeSave, parseCHF, SAVE_KEY, seedSave, SETTINGS_2D, useSettings } from './helpers';

/** Phase 03 – economy, analysis, finance area, price, saves of 0.2.1-alpha, mobile menus. */

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));
const LOCAL_021 = readFileSync(resolve(FIXTURES, 'localstorage-save-0.2.1-alpha.json'), 'utf8');

const saveV2 = (upgrades: Record<string, number>, money = 1000, reputation = 55) =>
  makeSave({ version: 2, money, reputation, upgrades: { chairlift: 0, blue_piste: 0, ...upgrades } });

async function dismissReport(page: Page) {
  const close = page.getByTestId('offline-close');
  if (await close.isVisible().catch(() => false)) await close.click();
}

test.beforeEach(async ({ context }) => {
  // economy/menu tests do not need the 3D world – keeps software-GL runners fast
  await useSettings(context, SETTINGS_2D);
});

test.describe('saves from 0.2.1-alpha', () => {
  test('the real localStorage save of 0.2.1-alpha loads, keeps its progress and is stored in the current format', async ({ page }) => {
    const original = JSON.parse(LOCAL_021);
    await page.addInitScript(
      ({ key, text }) => {
        if (sessionStorage.getItem('__seeded')) return;
        sessionStorage.setItem('__seeded', '1');
        localStorage.setItem(key, text);
      },
      { key: SAVE_KEY, text: LOCAL_021 },
    );
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    for (const [id, level] of Object.entries(original.state.upgrades as Record<string, number>)) {
      await expectLevel(page, id, level);
    }
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('save-now').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.version).toBe(CURRENT_SAVE_VERSION);
    expect(stored.state.pricing.ticketFactor).toBe(1);
    expect(stored.state.money).toBeGreaterThanOrEqual(original.state.money);
    // every 0.2.1 level is kept; the new facilities start unbuilt
    expect(stored.state.upgrades).toMatchObject(original.state.upgrades);
    expect(stored.state.upgrades.gondola).toBe(0);
    expect(stored.state.construction.projects).toEqual([]);
  });

  test('the export file of 0.2.1-alpha can be imported', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('start-game').click();
    await page.getByTestId('intro-skip').click();
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('import-file').setInputFiles(resolve(FIXTURES, 'export-0.2.1-alpha.json'));
    await page.getByRole('dialog').getByRole('button', { name: 'Importieren' }).click();
    await dismissReport(page);
    await expectLevel(page, 'chairlift', 1);
    await expectLevel(page, 'lift_capacity', 4);
  });
});

test.describe('investment analysis', () => {
  test('iPhone finding: T-bar 588 → 756 while demand limits is explained correctly', async ({ page }) => {
    await seedSave(page, saveV2({ lift_capacity: 1, piste_grooming: 1 }, 5000, 45));
    await page.goto('./');
    await continueGame(page);
    await page.getByTestId('nav-build').click();
    const card = page.getByTestId('upgrade-lift_capacity');
    await expect(card).toHaveAttribute('data-reason', 'demand_limited');
    await expect(card).toContainText('588');
    await expect(card).toContainText('756');
    const why = page.getByTestId('why-lift_capacity');
    await expect(why).toContainText('Die Nachfrage ist der Engpass');
    await expect(why).toContainText('Lohnt sich nach: Marketing');
    // the old, wrong hint is gone
    await expect(page.getByText('Bringt erst Gewinn, wenn mehr Kapazität vorhanden ist')).toHaveCount(0);
    await expect(page.getByTestId('payback-lift_capacity')).toHaveText('nicht absehbar');
    expect(parseCHF((await page.getByTestId('gain-lift_capacity').innerText()).replace('/Std', '').replace(/\s/g, ''))).toBeLessThan(0);
    await expect(page.getByTestId('badge-lift_capacity')).toHaveText('Lohnt sich später');
    // marketing pays off and shows a payback time
    await expect(page.getByTestId('upgrade-marketing')).toHaveAttribute('data-reason', 'pays_off');
    await expect(page.getByTestId('payback-marketing')).toHaveText(/Sek\.|Min\.|Std\.|Tag|sofort/);
    await expect(page.getByTestId('bottleneck-box')).toHaveAttribute('data-bottleneck', 'demand');
  });

  test('at the start the T-bar is the bottleneck and its upgrade is recommended', async ({ page }) => {
    await page.goto('./');
    await page.getByTestId('start-game').click();
    await page.getByTestId('intro-skip').click();
    await expect(page.getByTestId('bottleneck-box')).toHaveAttribute('data-bottleneck', 'lift');
    await expect(page.getByTestId('upgrade-lift_capacity')).toHaveAttribute('data-reason', 'pays_off');
    await expect(page.getByTestId('badge-lift_capacity')).toHaveText(/Empfohlen|Hilft beim Engpass/);
  });
});

test.describe('finance area', () => {
  test('all tabs render; history fills during an absence; the price forecast works before applying', async ({ page }) => {
    // 3 hours away → 12 history samples from the offline calculation
    await seedSave(page, saveV2({ lift_capacity: 4, piste_grooming: 2, ticket_office: 2, kiosk: 1, marketing: 1, parking: 1 }, 20_000, 60), 3 * 3600 * 1000);
    await page.goto('./');
    await continueGame(page);
    await dismissReport(page);
    await page.getByTestId('nav-finance').click();
    await expect(page.getByTestId('finance-net')).toBeVisible();
    await expect(page.getByTestId('fin-relation')).toContainText('variable Kosten');
    await expect(page.getByTestId('fin-stage')).toContainText('Stufe');

    await page.getByTestId('fin-tab-history').click();
    await expect(page.getByTestId('chart-net').locator('svg path')).toHaveCount(2);
    await expect(page.getByTestId('chart-visitors')).toBeVisible();

    await page.getByTestId('fin-tab-guests').click();
    await expect(page.getByTestId('segments').locator('.segment')).toHaveCount(5);
    await expect(page.getByTestId('guest-flow')).toContainText('Befördert');

    await page.getByTestId('fin-tab-invest').click();
    expect(parseCHF(await page.getByTestId('invest-total').innerText())).toBeGreaterThan(1000);

    await page.getByTestId('fin-tab-price').click();
    const before = parseCHF(await page.getByTestId('price-current').innerText());
    await page.getByTestId('price-slider').fill('130');
    await expect(page.getByTestId('price-draft')).not.toHaveText(await page.getByTestId('price-current').innerText());
    await expect(page.getByTestId('price-forecast')).toContainText('→');
    // nothing changed yet – only a forecast
    expect(parseCHF(await page.getByTestId('price-current').innerText())).toBe(before);
    await page.getByTestId('price-apply').click();
    await expect.poll(async () => parseCHF(await page.getByTestId('price-current').innerText())).toBeGreaterThan(before);
    await page.getByTestId('nav-settings').click();
    await page.getByTestId('save-now').click();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE_KEY);
    expect(stored.state.pricing.ticketFactor).toBe(1.3);
    expect(stored.state.history.samples.length).toBeGreaterThanOrEqual(12);
  });
});

test.describe('mobile menus', () => {
  test('panels leave the world visible, expand on demand and never clip text', async ({ page }) => {
    await seedSave(page, saveV2({ lift_capacity: 1, piste_grooming: 1 }, 5000));
    await page.goto('./');
    await continueGame(page);
    const vp = page.viewportSize()!;
    const portraitPhone = vp.width < 760 && vp.height > vp.width;
    for (const panel of ['build', 'finance'] as const) {
      await page.getByTestId(`nav-${panel}`).click();
      const box = page.getByTestId('panel');
      await box.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const compact = (await box.boundingBox())!;
      if (portraitPhone) {
        expect(compact.height).toBeLessThanOrEqual(vp.height * 0.52);
        // the 3D view moves the resort above the panel instead of hiding it beneath
        if (panel === 'build' && (await page.getByTestId('world-3d').count()) > 0) {
          await expect
            .poll(() => page.evaluate(() => (window as unknown as { __alpine?: { info(): { viewInset: number } } }).__alpine?.info().viewInset ?? 0))
            .toBeGreaterThan(compact.height * 0.8);
        }
        await page.getByTestId('panel-expand').click();
        await expect.poll(async () => (await box.boundingBox())!.height).toBeGreaterThan(compact.height + 100);
        await page.getByTestId('panel-expand').click();
      }
      // nothing in the panel overflows horizontally
      const overflow = await page.locator('.panel-body').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    }
    // the intro text at the top of the build menu is fully readable
    await page.getByTestId('nav-build').click();
    const intro = page.locator('.panel-intro').first();
    const clipped = await intro.evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(clipped).toBeLessThanOrEqual(1);
    await page.getByTestId('panel').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const introBox = (await intro.boundingBox())!;
    const bodyBox = (await page.locator('.panel-body').boundingBox())!;
    expect(introBox.y).toBeGreaterThanOrEqual(bodyBox.y - 1);
    expect(introBox.x + introBox.width).toBeLessThanOrEqual(bodyBox.x + bodyBox.width + 1);
    // finance tabs fit without horizontal scrolling
    await page.getByTestId('nav-finance').click();
    const tabsOverflow = await page.locator('.seg').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(tabsOverflow).toBeLessThanOrEqual(1);
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(pageOverflow).toBeLessThanOrEqual(0);
  });
});
