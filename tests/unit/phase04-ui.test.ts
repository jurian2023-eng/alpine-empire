import { describe, expect, it } from 'vitest';
import { forecastUpgrade } from '../../src/game/analysis';
import { computeEconomy } from '../../src/game/economy';
import { createInitialState } from '../../src/game/state';
import type { GameState, UpgradeLevels } from '../../src/game/types';
import { purchaseUpgrade, siteStatus } from '../../src/game/upgrades';
import { advance } from '../../src/game/simulation';

const NOW = 1_700_000_000_000;

function resort(levels: Partial<UpgradeLevels>, extra: Partial<GameState> = {}): GameState {
  const s = createInitialState(NOW);
  return { ...s, money: 1e7, reputation: 72, upgrades: { ...s.upgrades, ...levels }, ...extra };
}

const EARLY: Partial<UpgradeLevels> = { lift_capacity: 3, piste_grooming: 2, kiosk: 2, marketing: 1, parking: 2, chairlift: 1, blue_piste: 1, restaurant: 1, rental: 1 };

describe('lift usage by guest group', () => {
  it('a bigger T-bar never lowers revenue while demand is the bottleneck', () => {
    const s = resort(EARLY);
    expect(computeEconomy(s).bottleneck).toBe('demand');
    const f = forecastUpgrade(s, 'lift_capacity');
    expect(f.deltaRevenue).toBeGreaterThanOrEqual(-0.01);
    expect(f.after.visitorsPerHour).toBeCloseTo(f.before.visitorsPerHour, 6);
  });

  it('usage adds up to the transported guests and never exceeds a lift', () => {
    for (const levels of [{}, EARLY, { ...EARLY, larch_lift: 1, larch_piste: 1, express_lift: 2, red_piste: 1 }]) {
      const eco = computeEconomy(resort(levels));
      const sum = eco.lifts.reduce((s, l) => s + l.usage, 0);
      expect(sum).toBeCloseTo(eco.visitorsPerHour, 6);
      for (const l of eco.lifts) expect(l.usage).toBeLessThanOrEqual(l.capacity + 1e-6);
    }
  });

  it('without mountain lifts everyone rides the T-bar', () => {
    const eco = computeEconomy(resort({}));
    expect(eco.lifts).toHaveLength(1);
    expect(eco.lifts[0].usage).toBeCloseTo(eco.visitorsPerHour, 6);
    expect(eco.mountainShare).toBe(0);
  });

  it('beginners keep the T-bar busy once the chairlift runs', () => {
    const eco = computeEconomy(resort(EARLY));
    const tbar = eco.lifts.find((l) => l.id === 'tbar')!;
    const chair = eco.lifts.find((l) => l.id === 'chairlift')!;
    expect(tbar.usage).toBeGreaterThan(0);
    expect(chair.usage).toBeGreaterThan(tbar.usage);
  });
});

describe('build site status', () => {
  it('goes locked → available → building/planned → operating → complete', () => {
    expect(siteStatus(resort({}), 'restaurant')).toBe('locked'); // needs the kiosk
    const s = resort({ kiosk: 1, lift_capacity: 2, chairlift: 1, blue_piste: 1 });
    expect(siteStatus(s, 'hotel')).toBe('locked');
    expect(siteStatus(s, 'restaurant')).toBe('available');

    // three orders, two crews: the third waits
    let st = s;
    for (const id of ['restaurant', 'rental', 'workshop'] as const) {
      const r = purchaseUpgrade(st, id);
      if (!r.ok) throw new Error(`${id}: ${r.reason}`);
      st = r.state;
    }
    expect(siteStatus(st, 'restaurant')).toBe('building');
    expect(siteStatus(st, 'rental')).toBe('building');
    expect(siteStatus(st, 'workshop')).toBe('planned');

    const done = advance(st, 3 * 3600, 1).state;
    expect(siteStatus(done, 'restaurant')).toBe('operating');
    expect(siteStatus(done, 'workshop')).toBe('operating');

    const full = resort({ kiosk: 1, restaurant: 5 });
    expect(siteStatus(full, 'restaurant')).toBe('complete');
  });
});
