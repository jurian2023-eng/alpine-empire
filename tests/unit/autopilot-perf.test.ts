/**
 * Offline performance with the Alpine Autopilot (Phase 05).
 *
 * - Always: a 24 h absence of a fully built resort with all managers on
 *   level 3 (decision every 15 min, all permissions) stays within the same
 *   500 ms budget as the plain offline calculation (median of 3 runs).
 * - BENCH=1: timing statistics incl. the cold first run (`npm run bench:offline`).
 *
 * `npm test` runs this file alone after the others: a timing limit measured
 * while three other test files load all cores says little about the game.
 */
import { describe, expect, it } from 'vitest';
import { AUTOPILOT_PERMISSION_IDS, MANAGER_IDS, type AutopilotStrategyId } from '../../src/game/config/staff';
import { UPGRADES } from '../../src/game/config/upgrades';
import { withAutopilotSettings } from '../../src/game/autopilot';
import { computeOfflineProgress } from '../../src/game/offline';
import { createInitialState } from '../../src/game/state';
import { UPGRADE_IDS, type GameState, type UpgradeId } from '../../src/game/types';

const NOW = 1_800_000_000_000;
const DAY_MS = 24 * 3600 * 1000;

const LATE: Partial<Record<UpgradeId, number>> = {
  lift_capacity: 6, piste_grooming: 6, snowmaking: 6, ticket_office: 6, kiosk: 6, marketing: 6, parking: 8, chairlift: 4, blue_piste: 3,
  larch_lift: 3, larch_piste: 2, express_lift: 3, red_piste: 2, gondola: 3, black_piste: 2, restaurant: 4, mountain_hut: 3,
  panorama_restaurant: 3, guesthouse: 3, hotel: 4, rental: 4, ski_school: 3, souvenir_shop: 3, workshop: 2, vehicle_hall: 2,
  parking_garage: 2, groomer_compact: 2, groomer_winch: 2, snowmobile: 3, service_vehicle: 2,
};

function scenario(kind: 'full' | 'late', ceo: number, strategy: AutopilotStrategyId = 'balanced'): GameState {
  const s = createInitialState(NOW);
  for (const id of UPGRADE_IDS) s.upgrades[id] = kind === 'full' ? UPGRADES[id].maxLevel : (LATE[id] ?? 0);
  s.reputation = 95;
  s.stats.totalVisitors = 3e6;
  s.stats.upgradesBought = 200;
  s.stats.totalRevenue = 5e7;
  s.money = 5_000_000;
  for (const id of MANAGER_IDS) s.management.managers[id] = ceo;
  const permissions = Object.fromEntries(AUTOPILOT_PERMISSION_IDS.map((p) => [p, true])) as Record<(typeof AUTOPILOT_PERMISSION_IDS)[number], boolean>;
  return withAutopilotSettings(s, { enabled: true, offline: true, strategy, permissions, dailyLimit: 1_000_000_000 });
}

const time = (s: GameState) => {
  const t0 = performance.now();
  const r = computeOfflineProgress(s, NOW + DAY_MS);
  return { ms: performance.now() - t0, actions: r.report.management.actionCount };
};

describe('offline calculation with autopilot', () => {
  it('24 h, fully built, CEO level 3, all permissions: below 500 ms (median of 3)', () => {
    const s = scenario('full', 3);
    const runs = [time(s), time(s), time(s)];
    expect(runs[0].actions).toBeGreaterThan(0);
    const ms = runs.map((r) => r.ms).sort((a, b) => a - b);
    expect(ms[1]).toBeLessThan(500);
  });
});

describe.runIf(!!process.env.BENCH)('autopilot benchmark', () => {
  const RUNS = Number(process.env.BENCH_RUNS ?? 15);
  it('24 h offline with autopilot per scenario', () => {
    const rows: string[] = [];
    for (const [name, s] of [
      ['Vollausbau, Manager Stufe 1', scenario('full', 1)],
      ['Vollausbau, Manager Stufe 3', scenario('full', 3)],
      ['Spätphase, Manager Stufe 1', scenario('late', 1)],
      ['Spätphase, Manager Stufe 3', scenario('late', 3)],
      ['Spätphase, Stufe 3, Wachstum', scenario('late', 3, 'growth')],
    ] as const) {
      const runs = Array.from({ length: RUNS }, () => time(s));
      const xs = runs.map((r) => r.ms);
      const sorted = [...xs].sort((a, b) => a - b);
      const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
      rows.push(`| ${name} | ${runs[0].actions} | ${RUNS} | ${xs[0].toFixed(0)} | ${q(0.5).toFixed(0)} | ${sorted[0].toFixed(0)} | ${q(0.9).toFixed(0)} | ${sorted[sorted.length - 1].toFixed(0)} |`);
    }
    console.log(['| Szenario (24 h, Autopilot) | Aktionen | Läufe | erster | Median | min | p90 | max |', '|---|---|---|---|---|---|---|---|', ...rows].join('\n'));
  });
});
