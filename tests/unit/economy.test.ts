import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { computeEconomy, computeSteadyEconomy, naturalSnowDepth, snowQuality } from '../../src/game/economy';
import { createInitialState } from '../../src/game/state';

const NOW = 1_700_000_000_000;

describe('economy', () => {
  it('starting resort is profitable and lift-limited', () => {
    const eco = computeEconomy(createInitialState(NOW));
    expect(eco.netPerHour).toBeGreaterThan(0);
    expect(eco.grossPerHour).toBeGreaterThan(eco.costsPerHour);
    expect(eco.capacity).toBe(BALANCE.liftBaseCapacity);
    expect(eco.bottleneck).toBe('lift');
    expect(eco.visitorsPerHour).toBeLessThanOrEqual(eco.capacity);
  });

  it('visitors never exceed capacity or demand', () => {
    const s = createInitialState(NOW);
    for (const rep of [0, 25, 50, 100]) {
      const eco = computeEconomy({ ...s, reputation: rep });
      expect(eco.visitorsPerHour).toBeCloseTo(Math.min(eco.demand, eco.capacity), 6);
    }
  });

  it('lift upgrade raises capacity and revenue when lift is the bottleneck', () => {
    const s = createInitialState(NOW);
    const before = computeEconomy(s);
    const after = computeEconomy({ ...s, upgrades: { ...s.upgrades, lift_capacity: 1 } });
    expect(after.liftCapacity).toBeGreaterThan(before.liftCapacity);
    expect(after.visitorsPerHour).toBeGreaterThan(before.visitorsPerHour);
    expect(after.grossPerHour).toBeGreaterThan(before.grossPerHour);
  });

  it('ticket office raises price per visitor', () => {
    const s = createInitialState(NOW);
    const after = computeEconomy({ ...s, upgrades: { ...s.upgrades, ticket_office: 2 } });
    expect(after.ticketPrice).toBe(BALANCE.ticketBasePrice + 8);
  });

  it('marketing raises demand and costs', () => {
    const s = createInitialState(NOW);
    const before = computeEconomy(s);
    const after = computeEconomy({ ...s, upgrades: { ...s.upgrades, marketing: 1 } });
    expect(after.demand).toBeGreaterThan(before.demand);
    expect(after.costsPerHour).toBeGreaterThan(before.costsPerHour);
  });

  it('congestion lowers satisfaction', () => {
    // Snow as at the start of 0.5.0 (the scenario is about congestion, not snow).
    const s = { ...createInitialState(NOW), snowDepth: 52 };
    const calm = computeEconomy({ ...s, upgrades: { ...s.upgrades, lift_capacity: 5 } });
    const crowded = computeEconomy({ ...s, upgrades: { ...s.upgrades, marketing: 6 } });
    expect(crowded.utilization).toBeGreaterThan(1);
    expect(crowded.satisfaction).toBeLessThan(calm.satisfaction);
  });

  it('snow quality is bounded and monotonic', () => {
    expect(snowQuality(0)).toBe(BALANCE.snow.qualityMin);
    expect(snowQuality(500)).toBe(1);
    expect(snowQuality(40)).toBeLessThan(snowQuality(60));
  });

  it('natural snow stays within a plausible range', () => {
    for (let t = 0; t < 6 * 3600; t += 97) {
      const d = naturalSnowDepth(t);
      expect(d).toBeGreaterThan(10);
      expect(d).toBeLessThan(90);
    }
  });

  it('steady economy converges reputation to its target', () => {
    // Phase 06: the annual mean of four season fixed points – converged, so
    // it does not depend on the reputation it starts from.
    const s = createInitialState(NOW);
    const low = computeSteadyEconomy({ ...s, reputation: 10 });
    const high = computeSteadyEconomy({ ...s, reputation: 95 });
    expect(Math.abs(low.reputationTarget - high.reputationTarget)).toBeLessThan(0.5);
    expect(Math.abs(low.netPerHour - high.netPerHour) / Math.abs(high.netPerHour)).toBeLessThan(0.01);
  });
});
