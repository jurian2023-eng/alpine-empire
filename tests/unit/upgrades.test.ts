import { describe, expect, it } from 'vitest';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { getUpgradeInfo, previewUpgrade, purchaseUpgrade, upgradeCost } from '../../src/game/upgrades';
import { createInitialState } from '../../src/game/state';
import { UPGRADE_IDS, type UpgradeId } from '../../src/game/types';

const NOW = 1_700_000_000_000;

describe('upgrades', () => {
  it('defines every upgrade id exactly once', () => {
    expect(new Set(UPGRADE_ORDER)).toEqual(new Set(UPGRADE_IDS));
    expect(UPGRADE_IDS.length).toBeGreaterThanOrEqual(3);
  });

  it('costs grow with level', () => {
    for (const id of UPGRADE_IDS) {
      expect(upgradeCost(id, 1)).toBeGreaterThan(upgradeCost(id, 0));
    }
  });

  it('buys an affordable upgrade and deducts money', () => {
    const s = createInitialState(NOW);
    const cost = upgradeCost('lift_capacity', 0);
    const result = purchaseUpgrade(s, 'lift_capacity');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.money).toBe(s.money - cost);
    expect(result.state.upgrades.lift_capacity).toBe(1);
    expect(result.state.stats.upgradesBought).toBe(1);
    expect(result.state.tutorial.firstUpgradeDone).toBe(true);
    expect(s.upgrades.lift_capacity).toBe(0); // immutable
  });

  it('rejects purchase with insufficient funds', () => {
    const s = { ...createInitialState(NOW), money: 10 };
    const result = purchaseUpgrade(s, 'lift_capacity');
    expect(result).toEqual({ ok: false, reason: 'insufficient_funds' });
    const info = getUpgradeInfo(s, 'lift_capacity');
    expect(info.missingMoney).toBe(upgradeCost('lift_capacity', 0) - 10);
  });

  it('respects unlock requirements', () => {
    const s = { ...createInitialState(NOW), money: 1e9 };
    expect(getUpgradeInfo(s, 'snowmaking').status).toBe('locked');
    expect(purchaseUpgrade(s, 'snowmaking')).toEqual({ ok: false, reason: 'locked' });
    const groomed = purchaseUpgrade(s, 'piste_grooming');
    expect(groomed.ok).toBe(true);
    if (groomed.ok) expect(getUpgradeInfo(groomed.state, 'snowmaking').status).toBe('available');
  });

  it('stops at max level', () => {
    const s = { ...createInitialState(NOW), money: 1e12 };
    let state = s;
    const max = UPGRADES.lift_capacity.maxLevel;
    for (let i = 0; i < max; i++) {
      const r = purchaseUpgrade(state, 'lift_capacity');
      expect(r.ok).toBe(true);
      if (r.ok) state = r.state;
    }
    expect(state.upgrades.lift_capacity).toBe(max);
    expect(purchaseUpgrade(state, 'lift_capacity')).toEqual({ ok: false, reason: 'max_level' });
  });

  it('every upgrade has a visible economic effect', () => {
    const s = { ...createInitialState(NOW), money: 1e9 };
    // unlock everything one level so previews are meaningful
    // pistes of the new lifts exist, so a new lift is connected once built
    const unlocked = {
      ...s,
      upgrades: { ...s.upgrades, lift_capacity: 3, piste_grooming: 1, marketing: 1, chairlift: 1, blue_piste: 1, kiosk: 1, larch_piste: 1, red_piste: 1, black_piste: 1, gondola: 1 },
    };
    const rev = (e: ReturnType<typeof previewUpgrade>['after'], id: string) => e.revenue.find((r) => r.id === id)!.perHour;
    const cost = (e: ReturnType<typeof previewUpgrade>['after'], id: string) => e.costs.find((c) => c.id === id)!.perHour;
    const effects: Record<UpgradeId, (p: ReturnType<typeof previewUpgrade>) => boolean> = {
      lift_capacity: (p) => p.after.liftCapacity > p.before.liftCapacity,
      piste_grooming: (p) => p.after.satisfaction > p.before.satisfaction,
      snowmaking: (p) => p.after.snowTarget > p.before.snowTarget,
      ticket_office: (p) => p.after.ticketPrice > p.before.ticketPrice,
      kiosk: (p) => p.after.revenuePerVisitor > p.before.revenuePerVisitor,
      marketing: (p) => p.after.demand > p.before.demand,
      parking: (p) => p.after.parkingCapacity > p.before.parkingCapacity,
      chairlift: (p) => p.after.liftCapacity > p.before.liftCapacity,
      blue_piste: (p) => p.after.demand > p.before.demand && p.after.ticketPrice > p.before.ticketPrice,
      larch_lift: (p) => p.after.liftCapacity > p.before.liftCapacity,
      express_lift: (p) => p.after.liftCapacity > p.before.liftCapacity,
      gondola: (p) => p.after.liftCapacity > p.before.liftCapacity,
      larch_piste: (p) => p.after.demand > p.before.demand && p.after.ticketPrice > p.before.ticketPrice,
      red_piste: (p) => p.after.demand > p.before.demand && p.after.ticketPrice > p.before.ticketPrice,
      black_piste: (p) => p.after.demand > p.before.demand && p.after.ticketPrice > p.before.ticketPrice,
      restaurant: (p) => rev(p.after, 'gastronomy') > rev(p.before, 'gastronomy'),
      mountain_hut: (p) => rev(p.after, 'gastronomy') > rev(p.before, 'gastronomy'),
      panorama_restaurant: (p) => rev(p.after, 'gastronomy') > rev(p.before, 'gastronomy'),
      guesthouse: (p) => rev(p.after, 'lodging') > rev(p.before, 'lodging'),
      hotel: (p) => rev(p.after, 'lodging') > rev(p.before, 'lodging'),
      rental: (p) => rev(p.after, 'services') > rev(p.before, 'services'),
      ski_school: (p) => rev(p.after, 'services') > rev(p.before, 'services'),
      souvenir_shop: (p) => rev(p.after, 'services') > rev(p.before, 'services'),
      workshop: (p) => cost(p.after, 'maintenance') < cost(p.before, 'maintenance'),
      vehicle_hall: (p) => p.after.fleet.slots > p.before.fleet.slots,
      parking_garage: (p) => p.after.parkingCapacity > p.before.parkingCapacity,
      groomer_compact: (p) => p.after.grooming.power > p.before.grooming.power,
      groomer_winch: (p) => p.after.grooming.power > p.before.grooming.power,
      snowmobile: (p) => p.after.satisfaction > p.before.satisfaction,
      service_vehicle: (p) => cost(p.after, 'maintenance') < cost(p.before, 'maintenance'),
    };
    for (const id of UPGRADE_IDS) {
      expect(effects[id](previewUpgrade(unlocked, id)), id).toBe(true);
    }
  });
});

describe('upgrade value at game start', () => {
  it('lift and ticket office pay off from the first level', () => {
    const s = createInitialState(NOW);
    for (const id of ['lift_capacity', 'ticket_office'] as const) {
      const p = previewUpgrade(s, id);
      expect(p.steadyAfter.netPerHour, id).toBeGreaterThan(p.steadyBefore.netPerHour);
    }
  });

  it('grooming pays off as soon as the T-bar is no longer the bottleneck', () => {
    const s = createInitialState(NOW);
    const atStart = previewUpgrade(s, 'piste_grooming');
    // at the start the T-bar limits: happier guests cannot be transported
    expect(atStart.steadyBefore.bottleneck).toBe('lift');
    const r = purchaseUpgrade({ ...s, money: 10_000 }, 'lift_capacity');
    if (!r.ok) throw new Error('setup');
    const later = previewUpgrade(r.state, 'piste_grooming');
    expect(later.steadyAfter.netPerHour).toBeGreaterThan(later.steadyBefore.netPerHour);
  });
});
