import { describe, expect, it } from 'vitest';
import {
  bestPriceFactor,
  findEnabler,
  forecastPrice,
  forecastUpgrade,
  investedIn,
  investmentOverview,
  recommendUpgrade,
} from '../../src/game/analysis';
import { BALANCE } from '../../src/game/config/balance';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { createInitialState } from '../../src/game/state';
import type { GameState, UpgradeLevels } from '../../src/game/types';
import { upgradeCost } from '../../src/game/upgrades';

const NOW = 1_700_000_000_000;

function resort(levels: Partial<UpgradeLevels>, money = 0): GameState {
  const s = createInitialState(NOW);
  return { ...s, money, upgrades: { ...s.upgrades, ...levels } };
}

describe('upgrade forecast', () => {
  it('reports price, balance gap, gains, costs, net and payback consistently', () => {
    const s = resort({}, 100);
    const f = forecastUpgrade(s, 'lift_capacity');
    expect(f.cost).toBe(upgradeCost('lift_capacity', 0));
    expect(f.missingMoney).toBe(f.cost! - 100);
    expect(f.deltaCapacity).toBeCloseTo(BALANCE.liftBaseCapacity * UPGRADES.lift_capacity.effectPerLevel, 6);
    expect(f.deltaNet).toBeCloseTo(f.deltaRevenue - f.deltaCosts, 6);
    expect(f.reason).toBe('pays_off');
    expect(f.paybackHours).toBeCloseTo(f.cost! / f.deltaNet, 9);
    expect(f.bottleneck).toBe('lift');
  });

  it('iPhone finding: T-bar 588 → 756 P/h while demand is the limit is explained as a demand problem', () => {
    // The situation from the device test: more capacity, only more costs.
    const s = resort({ lift_capacity: 1, piste_grooming: 1 });
    const f = forecastUpgrade(s, 'lift_capacity');
    expect(Math.round(f.before.liftCapacity)).toBe(588);
    expect(Math.round(f.after.liftCapacity)).toBe(756);
    expect(f.bottleneck).toBe('demand');
    // Phase 06: over the year a few sunny peak days fill the T-bar, so the
    // forecast sees a handful more guests – still far from paying the costs.
    expect(f.deltaVisitors).toBeLessThan(0.005 * f.before.visitorsPerHour);
    expect(f.deltaNet).toBeLessThan(0);
    expect(f.deltaRevenue).toBeLessThan(0.5 * f.deltaCosts);
    expect(f.reason).toBe('demand_limited');
    expect(f.paybackHours).toBeNull();
    // something that raises demand makes it worthwhile
    expect(f.enabler).toBe('marketing');
  });

  it('a lift upgrade far beyond demand has no enabler in one step – and says so', () => {
    const f = forecastUpgrade(resort({ lift_capacity: 6 }), 'lift_capacity');
    expect(f.reason).toBe('demand_limited');
    expect(f.enabler).toBeNull();
  });

  it('marketing while the lift is full is explained as a lift problem', () => {
    const s = resort({ lift_capacity: 1, marketing: 4, parking: 3 });
    const f = forecastUpgrade(s, 'marketing');
    expect(f.deltaNet).toBeLessThanOrEqual(0.5);
    expect(f.reason).toBe('lift_limited');
    // no single purchase may be enough – but never a pointless suggestion
    expect([null, 'lift_capacity', 'chairlift']).toContain(f.enabler);
  });

  it('grooming at the very start is enabled by the T-bar upgrade', () => {
    const s = resort({});
    const f = forecastUpgrade(s, 'piste_grooming');
    expect(f.deltaNet).toBeLessThanOrEqual(0.5);
    expect(findEnabler(s, 'piste_grooming')).toBe('lift_capacity');
  });

  it('a maxed upgrade has no price and no payback', () => {
    const f = forecastUpgrade(resort({ blue_piste: 3, chairlift: 1, lift_capacity: 3 }), 'blue_piste');
    expect(f.reason).toBe('max_level');
    expect(f.cost).toBeNull();
    expect(f.paybackHours).toBeNull();
  });

  it('the recommendation always has a positive long-term gain', () => {
    const states = [resort({}), resort({ lift_capacity: 4, piste_grooming: 3, kiosk: 2, marketing: 2 }), resort({ lift_capacity: 3 }, 1e9)];
    for (const s of states) {
      const id = recommendUpgrade(s, 0);
      expect(id).not.toBeNull();
      expect(forecastUpgrade(s, id!).deltaNet).toBeGreaterThan(0);
    }
  });
});

describe('investment overview', () => {
  it('derives invested money from the levels', () => {
    expect(investedIn('lift_capacity', 0)).toBe(0);
    expect(investedIn('lift_capacity', 2)).toBe(upgradeCost('lift_capacity', 0) + upgradeCost('lift_capacity', 1));
    const o = investmentOverview(resort({ lift_capacity: 2, kiosk: 1 }));
    expect(o.total).toBe(investedIn('lift_capacity', 2) + investedIn('kiosk', 1));
    expect(o.levels).toBe(3);
    expect(o.maxLevels).toBe(UPGRADE_ORDER.reduce((s, id) => s + UPGRADES[id].maxLevel, 0));
    expect(o.totalPossible).toBeGreaterThan(o.total);
  });

  it('late levels get much more expensive (late-game scaling)', () => {
    const early = upgradeCost('marketing', 2) / upgradeCost('marketing', 1);
    const late = upgradeCost('marketing', 8) / upgradeCost('marketing', 7);
    expect(late).toBeGreaterThan(early * 1.5);
  });
});

describe('price forecast', () => {
  it('shows the effect of a price change before it is applied', () => {
    const s = resort({ lift_capacity: 4, piste_grooming: 3, ticket_office: 3 });
    const up = forecastPrice(s, 1.3);
    expect(up.factor).toBe(1.3);
    expect(up.deltaVisitors).toBeLessThan(0);
    expect(up.deltaSatisfaction).toBeLessThan(0);
    expect(up.after.ticketPrice).toBeGreaterThan(up.before.ticketPrice);
    const same = forecastPrice(s, s.pricing.ticketFactor);
    expect(same.deltaNet).toBe(0);
  });

  it('the best price stays inside a sensible range', () => {
    for (const s of [resort({}), resort({ lift_capacity: 4, marketing: 4, parking: 3 }), resort({ lift_capacity: 10, parking: 10 })]) {
      const f = bestPriceFactor(s);
      expect(f).toBeGreaterThanOrEqual(0.9);
      expect(f).toBeLessThanOrEqual(1.15);
    }
  });
});
