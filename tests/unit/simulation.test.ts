import { describe, expect, it } from 'vitest';
import { computeEconomy } from '../../src/game/economy';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';

const NOW = 1_700_000_000_000;

describe('simulation', () => {
  it('generates income automatically over time', () => {
    const s = createInitialState(NOW);
    const { state, report } = advance(s, 60);
    expect(state.money).toBeGreaterThan(s.money);
    expect(report.visitors).toBeGreaterThan(0);
    expect(report.gross).toBeGreaterThan(report.costs);
    expect(state.money - s.money).toBeCloseTo(report.net, 6);
    expect(state.simTime).toBeCloseTo(60, 9);
  });

  it('applies operating costs', () => {
    const s = createInitialState(NOW);
    const { report } = advance(s, 3600);
    const eco = computeEconomy(s);
    expect(report.costs).toBeGreaterThan(eco.costsPerHour * 0.8);
  });

  it('does not mutate the input state', () => {
    const s = createInitialState(NOW);
    const copy = JSON.parse(JSON.stringify(s));
    advance(s, 120);
    expect(s).toEqual(copy);
  });

  it('is consistent across step sizes', () => {
    const s = createInitialState(NOW);
    const fine = advance(s, 1800, 1).state;
    const coarse = advance(s, 1800, 10).state;
    expect(Math.abs(fine.money - coarse.money) / fine.money).toBeLessThan(0.01);
    expect(Math.abs(fine.reputation - coarse.reputation)).toBeLessThan(0.5);
  });

  it('ignores zero, negative and non-finite durations', () => {
    const s = createInitialState(NOW);
    for (const d of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      const { state, report } = advance(s, d);
      expect(state.money).toBe(s.money);
      expect(report.seconds).toBe(0);
    }
  });

  it('reputation drifts towards satisfaction target', () => {
    const s = createInitialState(NOW);
    const target = computeEconomy(s).reputationTarget;
    const later = advance(s, 3 * 3600, 5).state;
    expect(Math.abs(later.reputation - target)).toBeLessThan(Math.abs(s.reputation - target) + 5);
    expect(later.reputation).toBeGreaterThanOrEqual(0);
    expect(later.reputation).toBeLessThanOrEqual(100);
  });
});
