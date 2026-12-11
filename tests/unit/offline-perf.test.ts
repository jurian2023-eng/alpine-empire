/**
 * Offline performance and correctness of the economy cache.
 *
 * - Always: the cached level-dependent economy values match the uncached
 *   helper functions, also after levels change in place (construction
 *   completion), on import-like replacement and after a reset.
 * - DUMP_FILE=<path>: writes the full results of fixed scenarios (10 min to
 *   30 h, running projects, completions, prices, levels, online purchases).
 *   Used to compare two code versions bit for bit.
 * - BENCH=1: timing statistics (`npm run bench:offline`).
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UPGRADE_IDS, type GameState, type UpgradeId } from '../../src/game/types';
import {
  computeEconomy,
  fleetOf,
  groomingOf,
  liftCapacities,
  parkingCapacity,
  pisteCapacity,
  pisteList,
  referencePrice,
} from '../../src/game/economy';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import { purchaseUpgrade } from '../../src/game/upgrades';

const NOW = 1_800_000_000_000;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

const EARLY: Partial<Record<UpgradeId, number>> = {
  lift_capacity: 3, piste_grooming: 2, kiosk: 2, marketing: 1, parking: 2, chairlift: 1, blue_piste: 1, restaurant: 1, rental: 1,
};
const LATE: Partial<Record<UpgradeId, number>> = {
  lift_capacity: 6, piste_grooming: 6, snowmaking: 6, ticket_office: 6, kiosk: 6, marketing: 6, parking: 8, chairlift: 4, blue_piste: 3,
  larch_lift: 3, larch_piste: 2, express_lift: 3, red_piste: 2, gondola: 3, black_piste: 2, restaurant: 4, mountain_hut: 3,
  panorama_restaurant: 3, guesthouse: 3, hotel: 4, rental: 4, ski_school: 3, souvenir_shop: 3, workshop: 2, vehicle_hall: 2,
  parking_garage: 2, groomer_compact: 2, groomer_winch: 2, snowmobile: 3, service_vehicle: 2,
};

function withLevels(levels: Partial<Record<UpgradeId, number>>, factor: number, reputation = 70): GameState {
  const s = createInitialState(NOW);
  for (const [id, l] of Object.entries(levels)) s.upgrades[id as UpgradeId] = l as number;
  s.pricing.ticketFactor = factor;
  s.reputation = reputation;
  if (reputation >= 90) s.stats.totalVisitors = 3_000_000; // late game history
  return s;
}

function order(state: GameState, ids: UpgradeId[]): GameState {
  let s = state;
  const money = s.money;
  s.money = 1e13;
  for (const id of ids) {
    const r = purchaseUpgrade(s, id);
    if (!r.ok) throw new Error(`order ${id}: ${r.reason}`);
    s = r.state;
  }
  s.money = money;
  return s;
}

/** Start, mid game with four projects, late game with long projects. */
function scenarios(): { name: string; state: GameState }[] {
  return [
    { name: 'start', state: createInitialState(NOW) },
    { name: 'mid-projects-price120', state: order(withLevels(EARLY, 1.2), ['larch_lift', 'guesthouse', 'souvenir_shop', 'ski_school']) },
    { name: 'late-projects-price80', state: order(withLevels(LATE, 0.8, 95), ['hotel', 'gondola', 'groomer_compact']) },
  ];
}

const PERIODS = [
  ['10min', 10 * MIN],
  ['1h', HOUR],
  ['8h', 8 * HOUR],
  ['24h', 24 * HOUR],
  ['30h', 30 * HOUR],
] as const;

function summary(state: GameState) {
  const e = computeEconomy(state);
  return {
    visitorsPerHour: e.visitorsPerHour,
    grossPerHour: e.grossPerHour,
    costsPerHour: e.costsPerHour,
    satisfaction: e.satisfaction,
    liftCapacity: e.liftCapacity,
    lifts: e.lifts,
    buildings: e.buildings,
    segments: e.segments.map((s) => ({ id: s.id, visitors: s.visitors, satisfaction: s.satisfaction, demand: s.demand })),
    revenue: e.revenue,
    costs: e.costs,
  };
}

function runScenarios() {
  const out: Record<string, unknown> = {};
  for (const { name, state } of scenarios()) {
    for (const [label, ms] of PERIODS) {
      const r = computeOfflineProgress(state, NOW + ms);
      out[`${name}/${label}`] = { result: { ...r, state: undefined }, state: r.state, economy: summary(r.state) };
    }
  }
  // Online path: 1 s steps, a purchase in between (levels change mid run).
  let s = scenarios()[1].state;
  s = advance(s, 3600, 1).state;
  s = order(s, ['larch_piste']);
  s = advance(s, 2 * 3600, 1).state;
  out['online/mid-3h-with-order'] = { state: s, economy: summary(s) };
  // Alternating states with different levels must never see each other's values.
  const a = scenarios()[0].state;
  const b = scenarios()[2].state;
  out['alternate'] = [summary(a), summary(b), summary(a), summary(b)];
  return out;
}

describe('economy cache', () => {
  const uncached = (s: GameState) => ({
    lift: liftCapacities(s.upgrades).reduce((x, l) => x + l.capacity, 0),
    parking: parkingCapacity(s.upgrades),
    pistes: pisteCapacity(s.upgrades),
    pisteList: pisteList(s.upgrades),
    grooming: groomingOf(s.upgrades),
    fleet: fleetOf(s.upgrades),
    ref: referencePrice(s.upgrades),
  });
  const cached = (s: GameState) => {
    const e = computeEconomy(s);
    return {
      lift: e.liftCapacity,
      parking: e.parkingCapacity,
      pistes: e.pisteCapacity,
      pisteList: e.pisteList,
      grooming: e.grooming,
      fleet: e.fleet,
      ref: e.referencePrice,
    };
  };

  it('follows level changes made in place (construction completion, purchases)', () => {
    const s = withLevels(EARLY, 1);
    expect(cached(s)).toEqual(uncached(s));
    // same object, levels changed in place – as progressConstruction does
    for (const id of ['larch_lift', 'larch_piste', 'guesthouse', 'vehicle_hall', 'groomer_compact', 'parking'] as UpgradeId[]) {
      s.upgrades[id] += 1;
      expect(cached(s)).toEqual(uncached(s));
    }
  });

  it('follows replaced states (import, migration, reset) and every single level', () => {
    const late = withLevels(LATE, 1);
    expect(cached(late)).toEqual(uncached(late));
    const fresh = createInitialState(NOW); // reset / new game
    expect(cached(fresh)).toEqual(uncached(fresh));
    for (const id of UPGRADE_IDS) {
      const s = withLevels(LATE, 1);
      s.upgrades[id] = Math.max(0, s.upgrades[id] - 1);
      expect(cached(s), id).toEqual(uncached(s));
    }
  });

  it('reacts to values that are not cached (price, reputation, snow, modifiers)', () => {
    const s = withLevels(EARLY, 1);
    const base = computeEconomy(s);
    expect(computeEconomy({ ...s, pricing: { ...s.pricing, ticketFactor: 1.3 } }).ticketPrice).toBeGreaterThan(base.ticketPrice);
    expect(computeEconomy({ ...s, reputation: 20 }).demand).toBeLessThan(base.demand);
    expect(computeEconomy({ ...s, snowDepth: 2 }).snowQuality).toBeLessThan(base.snowQuality);
    const mods = { demand: 1, liftCapacity: 2, satisfaction: 0, costs: 1 };
    expect(computeEconomy(s, mods).liftCapacity).toBeCloseTo(base.liftCapacity * 2, 9);
    expect(computeEconomy(s).liftCapacity).toBe(base.liftCapacity);
  });

  it('hands out copies: changing a result never changes the next one', () => {
    const s = withLevels(LATE, 1);
    const first = computeEconomy(s);
    first.lifts[0].capacity = -1;
    first.pisteList[0].capacity = -1;
    first.grooming.power = -1;
    first.fleet.slots = -1;
    expect(cached(s)).toEqual(uncached(s));
  });
});

describe.runIf(!!process.env.DUMP_FILE)('scenario dump', () => {
  it('writes all scenario results', () => {
    writeFileSync(process.env.DUMP_FILE as string, JSON.stringify(runScenarios(), null, 1));
  });
});

describe.runIf(!!process.env.BENCH)('offline benchmark', () => {
  const RUNS = Number(process.env.BENCH_RUNS ?? 15);
  const stats = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    return { first: xs[0], median: q(0.5), min: s[0], p90: q(0.9), max: s[s.length - 1] };
  };
  it('24 h offline per scenario', () => {
    const rows: string[] = [];
    for (const { name, state } of scenarios()) {
      const times: number[] = [];
      for (let i = 0; i < RUNS; i++) {
        const t0 = performance.now();
        computeOfflineProgress(state, NOW + 24 * HOUR);
        times.push(performance.now() - t0);
      }
      const st = stats(times);
      rows.push(`| ${name} | ${RUNS} | ${st.first.toFixed(0)} | ${st.median.toFixed(0)} | ${st.min.toFixed(0)} | ${st.p90.toFixed(0)} | ${st.max.toFixed(0)} |`);
    }
    console.log(['| Szenario (24 h) | Läufe | erster | Median | min | p90 | max |', '|---|---|---|---|---|---|---|', ...rows].join('\n'));
  });
});
