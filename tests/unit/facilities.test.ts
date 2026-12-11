import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { SEGMENT_IDS, SEGMENTS } from '../../src/game/config/guests';
import { UPGRADES } from '../../src/game/config/upgrades';
import { chairliftCapacity, computeEconomy, NO_MODIFIERS, tbarCapacity } from '../../src/game/economy';
import { currentConditions } from '../../src/game/world';
import { FACILITIES, FACILITY_IDS, facilityReport } from '../../src/game/facilities';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import { getUpgradeInfo, purchaseUpgrade } from '../../src/game/upgrades';
import type { GameState } from '../../src/game/types';

const NOW = 1_700_000_000_000;

function withLevels(levels: Partial<GameState['upgrades']>, money = 1e9): GameState {
  const s = createInitialState(NOW);
  return { ...s, money, upgrades: { ...s.upgrades, ...levels } };
}

describe('chairlift', () => {
  it('is locked until the T-bar reaches level 3', () => {
    expect(getUpgradeInfo(withLevels({ lift_capacity: 2 }), 'chairlift').status).toBe('locked');
    expect(getUpgradeInfo(withLevels({ lift_capacity: 3 }), 'chairlift').status).toBe('available');
  });

  it('purchase deducts the price and, once built, adds its own capacity to the lift system', () => {
    const s = withLevels({ lift_capacity: 3 }, 50_000);
    const before = computeEconomy(s);
    const r = purchaseUpgrade(s, 'chairlift');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(50_000 - UPGRADES.chairlift.baseCost);
    // Phase 04: the chairlift is a construction project first
    expect(r.state.upgrades.chairlift).toBe(0);
    expect(r.state.construction.projects).toHaveLength(1);
    const built = advance(r.state, UPGRADES.chairlift.buildMinutes! * 60 + 1, 1).state;
    expect(built.construction.projects).toHaveLength(0);
    const after = computeEconomy(built);
    r.state = built;
    expect(chairliftCapacity(r.state.upgrades)).toBe(BALANCE.chairliftBaseCapacity);
    expect(after.liftCapacity).toBeCloseTo(before.liftCapacity + BALANCE.chairliftBaseCapacity, 6);
    expect(after.lifts.map((l) => l.id)).toEqual(['tbar', 'chairlift']);
    // T-bar keeps its capacity
    expect(after.lifts[0].capacity).toBe(tbarCapacity(r.state.upgrades));
  });

  it('expansions raise capacity and operating costs', () => {
    const one = computeEconomy(withLevels({ lift_capacity: 3, chairlift: 1 }));
    const two = computeEconomy(withLevels({ lift_capacity: 3, chairlift: 2 }));
    expect(two.liftCapacity - one.liftCapacity).toBeCloseTo(UPGRADES.chairlift.effectPerLevel, 6);
    expect(two.costsPerHour).toBeGreaterThan(one.costsPerHour);
  });

  it('never counts a visitor twice: visitors ≤ min(demand, total capacity), revenue = visitors × spend', () => {
    for (const levels of [{}, { lift_capacity: 3, chairlift: 1 }, { lift_capacity: 10, chairlift: 5, blue_piste: 3, parking: 10, marketing: 10 }]) {
      const eco = computeEconomy(withLevels(levels));
      expect(eco.visitorsPerHour).toBeLessThanOrEqual(eco.demand + 1e-9);
      expect(eco.visitorsPerHour).toBeLessThanOrEqual(eco.capacity + 1e-9);
      expect(eco.capacity).toBeLessThanOrEqual(eco.liftCapacity + 1e-9);
      expect(eco.grossPerHour).toBeCloseTo(eco.visitorsPerHour * eco.revenuePerVisitor, 6);
    }
  });

  it('does not create an implausible income jump when demand is the limit', () => {
    // Demand-limited resort: the extra capacity itself brings nobody new –
    // only the (bounded) attractiveness of a modern lift for each guest group.
    const s = withLevels({ lift_capacity: 10, parking: 10 });
    const before = computeEconomy(s);
    expect(before.bottleneck).toBe('demand');
    const after = computeEconomy({ ...s, upgrades: { ...s.upgrades, chairlift: 1 } });
    const maxGrowth = Math.max(...SEGMENT_IDS.map((id) => 1 + SEGMENTS[id].chairliftAttraction / SEGMENTS[id].baseAttraction));
    expect(after.visitorsPerHour).toBeLessThanOrEqual(before.visitorsPerHour * maxGrowth + 1e-9);
    expect(after.potentialDemand).toBeLessThanOrEqual(before.potentialDemand * maxGrowth + 1e-9);
    expect(after.potentialDemand).toBeGreaterThan(before.potentialDemand);
  });

  it('pays off when the lifts are the bottleneck', () => {
    const s = { ...withLevels({ lift_capacity: 3, marketing: 5, parking: 5, piste_grooming: 3, ticket_office: 3 }), reputation: 75 };
    expect(computeEconomy(s).bottleneck).toBe('lift');
    const before = advance(s, 3600).report.net;
    const after = advance({ ...s, upgrades: { ...s.upgrades, chairlift: 1 } }, 3600).report.net;
    expect(after).toBeGreaterThan(before);
  });
});

describe('blue piste', () => {
  it('unlocks only after the chairlift has been built', () => {
    expect(getUpgradeInfo(withLevels({ lift_capacity: 3 }), 'blue_piste').status).toBe('locked');
    const built = purchaseUpgrade(withLevels({ lift_capacity: 3 }), 'chairlift');
    expect(built.ok).toBe(true);
    if (built.ok) expect(getUpgradeInfo(built.state, 'blue_piste').status).toBe('available');
  });

  it('raises demand, ticket price and satisfaction and counts as a second piste', () => {
    const base = computeEconomy(withLevels({ lift_capacity: 3, chairlift: 1 }));
    const blue = computeEconomy(withLevels({ lift_capacity: 3, chairlift: 1, blue_piste: 1 }));
    expect(base.pistes).toBe(1);
    expect(blue.pistes).toBe(2);
    expect(blue.demand).toBeGreaterThan(base.demand);
    expect(blue.ticketPrice).toBe(base.ticketPrice + BALANCE.bluePiste.ticketPerLevel);
    expect(blue.satisfaction).toBeGreaterThan(base.satisfaction);
  });
});

describe('facility reports', () => {
  it('every facility maps to an existing upgrade or the overall operation', () => {
    for (const id of FACILITY_IDS) {
      const def = FACILITIES[id];
      if (def.upgrade) expect(UPGRADES[def.upgrade]).toBeDefined();
    }
  });

  it('reports unbuilt facilities as not built with a construction price', () => {
    const r = facilityReport(withLevels({ lift_capacity: 3 }), 'chairlift');
    expect(r.built).toBe(false);
    expect(r.upgrade?.cost).toBe(UPGRADES.chairlift.baseCost);
    expect(r.upkeepPerHour).toBe(0);
    expect(r.contributionPerHour).toBe(0);
  });

  it('reports upkeep and contribution of a built facility', () => {
    const s = { ...withLevels({ lift_capacity: 3, marketing: 5, parking: 5, piste_grooming: 3, chairlift: 2 }), reputation: 75 };
    const r = facilityReport(s, 'chairlift');
    expect(r.built).toBe(true);
    expect(r.upkeepPerHour).toBeGreaterThan(0);
    expect(r.contributionPerHour).toBeGreaterThan(0);
    // ordinary upgrades count as built at level 0 (they already exist)
    expect(facilityReport(createInitialState(NOW), 'tbar').built).toBe(true);
    // the valley station shows the whole operation
    const t = facilityReport(s, 'talstation');
    expect(t.upgrade).toBeNull();
    expect(t.contributionPerHour).toBeCloseTo(computeEconomy(s, NO_MODIFIERS, currentConditions(s, NO_MODIFIERS)).netPerHour, 6);
  });
});
