import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';

const NOW = 1_700_000_000_000;
const HOUR = 3600 * 1000;

describe('offline progress', () => {
  it('credits income for 8 hours of absence', () => {
    const s = createInitialState(NOW);
    const r = computeOfflineProgress(s, NOW + 8 * HOUR);
    expect(r.anomaly).toBe('none');
    expect(r.capped).toBe(false);
    expect(r.creditedSeconds).toBeCloseTo(8 * 3600, 6);
    expect(r.report.visitors).toBeGreaterThan(1000);
    expect(r.report.net).toBeGreaterThan(0);
    expect(r.state.money).toBeCloseTo(s.money + r.report.net, 4);
    expect(r.state.lastTickAt).toBe(NOW + 8 * HOUR);
  });

  it('matches the online simulation closely', () => {
    const s = createInitialState(NOW);
    const offline = computeOfflineProgress(s, NOW + 2 * HOUR).state;
    const online = advance(s, 2 * 3600, 1).state;
    expect(Math.abs(offline.money - online.money) / online.money).toBeLessThan(0.01);
  });

  it('never credits twice for the same interval (reload protection)', () => {
    const s = createInitialState(NOW);
    const first = computeOfflineProgress(s, NOW + 3 * HOUR);
    const second = computeOfflineProgress(first.state, NOW + 3 * HOUR);
    expect(second.creditedSeconds).toBe(0);
    expect(second.state.money).toBe(first.state.money);
    // a later reload only credits the additional time
    const third = computeOfflineProgress(first.state, NOW + 3 * HOUR + 10_000);
    expect(third.creditedSeconds).toBeCloseTo(10, 6);
  });

  it('handles negative time differences without penalty', () => {
    const s = createInitialState(NOW);
    const r = computeOfflineProgress(s, NOW - 5 * HOUR);
    expect(r.anomaly).toBe('clock_backwards');
    expect(r.state.money).toBe(s.money);
    expect(r.state.lastTickAt).toBe(NOW - 5 * HOUR);
  });

  it('handles invalid stored timestamps', () => {
    for (const bad of [Number.NaN, 0, -1, Number.POSITIVE_INFINITY]) {
      const s = { ...createInitialState(NOW), lastTickAt: bad };
      const r = computeOfflineProgress(s, NOW);
      expect(r.anomaly).toBe('invalid_timestamp');
      expect(r.state.money).toBe(s.money);
      expect(r.state.lastTickAt).toBe(NOW);
    }
  });

  it('handles an invalid current time', () => {
    const s = createInitialState(NOW);
    const r = computeOfflineProgress(s, Number.NaN);
    expect(r.anomaly).toBe('invalid_timestamp');
    expect(r.state.money).toBe(s.money);
  });

  it('caps extremely long absences at the configured limit', () => {
    const s = createInitialState(NOW);
    const r = computeOfflineProgress(s, NOW + 400 * 24 * HOUR);
    expect(r.capped).toBe(true);
    expect(r.creditedSeconds).toBe(BALANCE.offline.maxSeconds);
    expect(Number.isFinite(r.state.money)).toBe(true);
  });

  it('supports a custom offline limit', () => {
    const s = createInitialState(NOW);
    const r = computeOfflineProgress(s, NOW + 5 * HOUR, { maxSeconds: 3600 });
    expect(r.capped).toBe(true);
    expect(r.creditedSeconds).toBe(3600);
  });

  it('computes 24 hours quickly', () => {
    const s = createInitialState(NOW);
    const t0 = performance.now();
    computeOfflineProgress(s, NOW + 24 * HOUR);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
