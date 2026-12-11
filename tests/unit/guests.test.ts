import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { SEGMENT_IDS, SEGMENTS } from '../../src/game/config/guests';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { computeEconomy, computeSteadyEconomy, priceDemandEffect, waitMinutes, NO_MODIFIERS } from '../../src/game/economy';
import { createInitialState } from '../../src/game/state';
import type { GameState, UpgradeLevels } from '../../src/game/types';

const NOW = 1_700_000_000_000;

function resort(levels: Partial<UpgradeLevels>, extra: Partial<GameState> = {}): GameState {
  const s = createInitialState(NOW);
  return { ...s, ...extra, upgrades: { ...s.upgrades, ...levels } };
}

const FULL = Object.fromEntries(UPGRADE_ORDER.map((id) => [id, UPGRADES[id].maxLevel])) as UpgradeLevels;
const MID: Partial<UpgradeLevels> = { lift_capacity: 4, piste_grooming: 3, snowmaking: 2, ticket_office: 3, kiosk: 2, marketing: 2, parking: 1, chairlift: 1, blue_piste: 1 };

describe('guest groups', () => {
  it('market shares add up to 1 and every group has sensible parameters', () => {
    const sum = SEGMENT_IDS.reduce((s, id) => s + SEGMENTS[id].share, 0);
    expect(sum).toBeCloseTo(1, 9);
    for (const id of SEGMENT_IDS) {
      const g = SEGMENTS[id];
      expect(g.elasticity).toBeGreaterThan(0);
      expect(g.carShare).toBeGreaterThanOrEqual(0);
      expect(g.carShare).toBeLessThanOrEqual(1);
    }
  });

  it('no double counting: groups sum exactly to the resort totals', () => {
    for (const levels of [{}, MID, FULL]) {
      const eco = computeEconomy(resort(levels, { reputation: 70 }));
      const visitors = eco.segments.reduce((s, x) => s + x.visitors, 0);
      const demand = eco.segments.reduce((s, x) => s + x.demand, 0);
      expect(visitors).toBeCloseTo(eco.visitorsPerHour, 6);
      expect(demand).toBeCloseTo(eco.demand, 6);
      // each transported guest pays exactly one ticket
      const tickets = eco.revenue.find((r) => r.id === 'tickets')!.perHour;
      expect(tickets).toBeCloseTo(eco.visitorsPerHour * eco.ticketPrice, 4);
      // the guest flow only ever shrinks
      expect(eco.demand).toBeLessThanOrEqual(eco.potentialDemand + 1e-9);
      expect(eco.arrivals).toBeLessThanOrEqual(eco.demand + 1e-9);
      expect(eco.visitorsPerHour).toBeLessThanOrEqual(eco.arrivals + 1e-9);
      expect(eco.visitorsPerHour).toBeLessThanOrEqual(eco.liftCapacity + 1e-9);
      expect(eco.carGuestsPerHour).toBeLessThanOrEqual(eco.parkingCapacity + 1e-6);
    }
  });

  it('families spend most at the kiosk, tourists care least about the price', () => {
    const eco = computeEconomy(resort(MID, { reputation: 70 }));
    const by = Object.fromEntries(eco.segments.map((s) => [s.id, s]));
    expect(SEGMENTS.families.kioskFactor).toBeGreaterThan(SEGMENTS.beginners.kioskFactor);
    expect(by.tourists.revenuePerGuest).toBeGreaterThan(by.beginners.revenuePerGuest);
    const expensive = computeEconomy(resort(MID, { reputation: 70, pricing: { ticketFactor: 1.4 } }));
    const ratio = (id: string) => expensive.segments.find((s) => s.id === id)!.demand / eco.segments.find((s) => s.id === id)!.demand;
    expect(ratio('tourists')).toBeGreaterThan(ratio('families'));
  });

  it('experts stay a small group until demanding pistes exist', () => {
    const eco = computeSteadyEconomy(resort(FULL));
    const experts = eco.segments.find((s) => s.id === 'experts')!;
    expect(experts.visitors / eco.visitorsPerHour).toBeLessThan(SEGMENTS.experts.share);
  });

  it('the blue piste attracts intermediates more than beginners', () => {
    const without = computeEconomy(resort({ ...MID, blue_piste: 0 }, { reputation: 70 }));
    const withBlue = computeEconomy(resort({ ...MID, blue_piste: 1 }, { reputation: 70 }));
    const gain = (id: string) => withBlue.segments.find((s) => s.id === id)!.attraction / without.segments.find((s) => s.id === id)!.attraction;
    expect(gain('intermediate')).toBeGreaterThan(gain('beginners'));
  });

  it('reputation, marketing and snow raise demand', () => {
    const base = computeEconomy(resort({ lift_capacity: 10, parking: 10 }, { reputation: 40 }));
    expect(computeEconomy(resort({ lift_capacity: 10, parking: 10 }, { reputation: 80 })).demand).toBeGreaterThan(base.demand);
    expect(computeEconomy(resort({ lift_capacity: 10, parking: 10, marketing: 3 }, { reputation: 40 })).demand).toBeGreaterThan(base.demand);
    expect(computeEconomy(resort({ lift_capacity: 10, parking: 10 }, { reputation: 40, snowDepth: 10 })).demand).toBeLessThan(base.demand);
  });
});

describe('ticket price and elasticity', () => {
  it('the price effect is 1 at the reference price and falls monotonically', () => {
    expect(priceDemandEffect(1, 1.5)).toBe(1);
    let prev = Infinity;
    for (let f = 0.7; f <= 1.5; f += 0.05) {
      const e = priceDemandEffect(f, 1.2);
      expect(e).toBeLessThan(prev);
      prev = e;
    }
    // above the reference price demand falls faster than a plain power law
    expect(priceDemandEffect(1.4, 1)).toBeLessThan(Math.pow(1.4, -1));
  });

  it('the price factor is clamped to the allowed range', () => {
    const lo = computeEconomy(resort({}, { pricing: { ticketFactor: 0.1 } }));
    const hi = computeEconomy(resort({}, { pricing: { ticketFactor: 9 } }));
    expect(lo.priceFactor).toBe(BALANCE.pricing.minFactor);
    expect(hi.priceFactor).toBe(BALANCE.pricing.maxFactor);
  });

  it('extreme prices never give unlimited income and the default price works well', () => {
    for (const levels of [{}, MID, FULL]) {
      const nets = [0.7, 0.85, 1, 1.15, 1.3, 1.5].map((f) => computeSteadyEconomy(resort(levels, { pricing: { ticketFactor: f } })).netPerHour);
      const best = Math.max(...nets);
      const atDefault = nets[2];
      const atMax = nets[5];
      expect(atMax).toBeLessThan(atDefault);
      expect(atDefault).toBeGreaterThan(best * 0.9);
    }
  });

  it('a higher price lowers satisfaction, a lower price raises it', () => {
    const at = (f: number) => computeEconomy(resort(MID, { reputation: 70, pricing: { ticketFactor: f } })).satisfaction;
    expect(at(1.3)).toBeLessThan(at(1));
    expect(at(0.8)).toBeGreaterThan(at(1));
  });
});

describe('bottlenecks, waiting time and capacities', () => {
  it('waiting time grows with lift load and is bounded', () => {
    expect(waitMinutes(0)).toBe(BALANCE.wait.minMinutes);
    expect(waitMinutes(1.2)).toBeGreaterThan(waitMinutes(0.9));
    expect(waitMinutes(100)).toBe(BALANCE.wait.maxMinutes);
  });

  it('the T-bar is the bottleneck at the start', () => {
    const eco = computeEconomy(createInitialState(NOW));
    expect(eco.bottleneck).toBe('lift');
    expect(eco.waitMinutes).toBeGreaterThan(5);
  });

  it('with ample lifts and parking, demand is the bottleneck', () => {
    const eco = computeEconomy(resort({ lift_capacity: 10, parking: 10 }, { reputation: 50 }));
    expect(eco.bottleneck).toBe('demand');
    expect(eco.visitorsPerHour).toBeCloseTo(eco.demand, 6);
  });

  it('parking becomes the bottleneck when lifts are big and the lot is small', () => {
    const eco = computeEconomy(resort({ lift_capacity: 10, chairlift: 3, marketing: 6, blue_piste: 2 }, { reputation: 90 }));
    expect(eco.bottleneck).toBe('parking');
    expect(eco.lostAtParking).toBeGreaterThan(0);
  });

  it('marketing without capacity creates queues and lowers satisfaction', () => {
    const calm = computeEconomy(resort({ lift_capacity: 5 }, { reputation: 60 }));
    const crowded = computeEconomy(resort({ marketing: 6 }, { reputation: 60 }));
    expect(crowded.waitMinutes).toBeGreaterThan(calm.waitMinutes);
    expect(crowded.satisfaction).toBeLessThan(calm.satisfaction);
  });

  it('crowded pistes lower satisfaction', () => {
    const base = resort({ lift_capacity: 10, chairlift: 5, parking: 10, marketing: 10 }, { reputation: 100 });
    const eco = computeEconomy(base);
    expect(eco.pisteLoad).toBeGreaterThan(1);
    const roomy = computeEconomy({ ...base, upgrades: { ...base.upgrades, blue_piste: 3 } });
    expect(roomy.pisteLoad).toBeLessThan(eco.pisteLoad);
  });
});

describe('revenue and costs', () => {
  it('kiosk and parking only earn once they exist', () => {
    const start = computeEconomy(createInitialState(NOW));
    expect(start.revenue.find((r) => r.id === 'kiosk')!.perHour).toBe(0);
    expect(start.revenue.find((r) => r.id === 'parking')!.perHour).toBe(0);
    const later = computeEconomy(resort({ lift_capacity: 2, kiosk: 1, marketing: 1, parking: 1 }));
    expect(later.revenue.find((r) => r.id === 'kiosk')!.perHour).toBeGreaterThan(0);
    expect(later.revenue.find((r) => r.id === 'parking')!.perHour).toBeGreaterThan(0);
  });

  it('every cost category exists and totals match', () => {
    const eco = computeEconomy(resort(MID, { reputation: 70 }));
    expect(eco.costs.map((c) => c.id)).toEqual(['staff', 'energy', 'maintenance', 'snowmaking', 'grooming', 'marketing', 'goods', 'buildings', 'vehicles']);
    expect(eco.costs.reduce((s, c) => s + c.perHour, 0)).toBeCloseTo(eco.costsPerHour, 6);
    expect(eco.revenue.reduce((s, r) => s + r.perHour, 0)).toBeCloseTo(eco.grossPerHour, 6);
    expect(eco.netPerHour).toBeCloseTo(eco.grossPerHour - eco.costsPerHour, 6);
  });

  it('more guests raise revenue and the variable costs', () => {
    const few = computeEconomy(resort({ ...MID, lift_capacity: 10, parking: 10 }, { reputation: 30 }));
    const many = computeEconomy(resort({ ...MID, lift_capacity: 10, parking: 10 }, { reputation: 90 }));
    expect(many.visitorsPerHour).toBeGreaterThan(few.visitorsPerHour);
    expect(many.grossPerHour).toBeGreaterThan(few.grossPerHour);
    expect(many.variableCostsPerHour).toBeGreaterThan(few.variableCostsPerHour);
    const fixed = (e: typeof few) => e.costsPerHour - e.variableCostsPerHour;
    expect(fixed(many)).toBeCloseTo(fixed(few), 6);
  });

  it('economy modifiers (hook for future managers) default to neutral', () => {
    const s = resort(MID, { reputation: 70 });
    const plain = computeEconomy(s);
    const managed = computeEconomy(s, { ...NO_MODIFIERS, demand: 1.1, liftCapacity: 1.1, satisfaction: 0.02, costs: 0.9 });
    expect(managed.costsPerHour).toBeLessThan(plain.costsPerHour * 1.05);
    expect(managed.liftCapacity).toBeCloseTo(plain.liftCapacity * 1.1, 6);
  });
});
