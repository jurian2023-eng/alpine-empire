import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import type { GameState } from '../../src/game/types';

const NOW = 1_700_000_000_000;
const MIN = 60;
const H = 3600;

function midGame(): GameState {
  const s = createInitialState(NOW);
  return {
    ...s,
    money: 50_000,
    reputation: 70,
    upgrades: { ...s.upgrades, lift_capacity: 4, piste_grooming: 3, snowmaking: 2, ticket_office: 3, kiosk: 2, marketing: 2, parking: 1, chairlift: 1, blue_piste: 1 },
  };
}

describe('offline periods (10 min … 7 days) are consistent with live play', () => {
  const periods: [string, number][] = [
    ['10 Min.', 10 * MIN],
    ['1 Std.', H],
    ['8 Std.', 8 * H],
    ['24 Std.', 24 * H],
    ['72 Std.', 72 * H],
    ['7 Tage', 7 * 24 * H],
  ];

  for (const [label, seconds] of periods) {
    it(`${label}: credited time, money and visitors match the online simulation (capped at 24 h)`, () => {
      const s = midGame();
      const off = computeOfflineProgress(s, NOW + seconds * 1000);
      const credited = Math.min(seconds, BALANCE.offline.maxSeconds);
      expect(off.anomaly).toBe('none');
      expect(off.capped).toBe(seconds > BALANCE.offline.maxSeconds);
      expect(off.creditedSeconds).toBeCloseTo(credited, 6);
      expect(off.state.lastTickAt).toBe(NOW + seconds * 1000);
      const online = advance(s, credited, 1).state;
      const gainOff = off.state.money - s.money;
      const gainOn = online.money - s.money;
      expect(gainOff).toBeGreaterThan(0);
      expect(Math.abs(gainOff - gainOn) / gainOn).toBeLessThan(0.01);
      expect(Math.abs(off.state.stats.totalVisitors - online.stats.totalVisitors) / online.stats.totalVisitors).toBeLessThan(0.01);
      // the report equals the change of the state (no double credit)
      expect(off.report.net).toBeCloseTo(gainOff, 4);
      expect(off.state.stats.totalRevenue - s.stats.totalRevenue).toBeCloseTo(off.report.gross, 4);
      expect(off.state.stats.totalCosts - s.stats.totalCosts).toBeCloseTo(off.report.costs, 4);
      // costs by category add up
      const costs = Object.values(off.report.costsBy).reduce((a, b) => a + b, 0);
      expect(costs).toBeCloseTo(off.report.costs, 3);
      // bounded storage and no runaway values
      expect(off.state.history.samples.length).toBeLessThanOrEqual(BALANCE.history.maxSamples);
      expect(JSON.stringify(off.state).length).toBeLessThan(60_000);
      expect(off.state.reputation).toBeLessThanOrEqual(100);
      expect(Number.isFinite(off.state.money)).toBe(true);
    });
  }

  it('72 hours and 7 days credit exactly what 24 hours credit (no runaway growth)', () => {
    const s = midGame();
    const d1 = computeOfflineProgress(s, NOW + 24 * H * 1000).state.money;
    const d3 = computeOfflineProgress(s, NOW + 72 * H * 1000).state.money;
    const d7 = computeOfflineProgress(s, NOW + 7 * 24 * H * 1000).state.money;
    expect(d3).toBeCloseTo(d1, 6);
    expect(d7).toBeCloseTo(d1, 6);
  });

  it('a reload at the same moment never credits twice; split absences add up', () => {
    const s = midGame();
    const once = computeOfflineProgress(s, NOW + 8 * H * 1000).state;
    const twice = computeOfflineProgress(once, NOW + 8 * H * 1000).state;
    expect(twice.money).toBe(once.money);
    const a = computeOfflineProgress(s, NOW + 4 * H * 1000).state;
    const b = computeOfflineProgress(a, NOW + 8 * H * 1000).state;
    expect(Math.abs(b.money - once.money) / (once.money - s.money)).toBeLessThan(0.005);
  });
});
