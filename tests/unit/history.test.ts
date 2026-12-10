import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import { parseSave, serializeSave } from '../../src/game/save/saveSystem';

const NOW = 1_700_000_000_000;
const H = 3600;

describe('finance history', () => {
  it('records one sample per interval and sums match the lifetime statistics', () => {
    const s = createInitialState(NOW);
    const { state } = advance(s, 2 * H, 1);
    expect(state.history.samples.length).toBe((2 * H) / BALANCE.history.sampleSeconds);
    const revenue = state.history.samples.reduce((a, x) => a + x.revenue, 0);
    expect(Math.abs(revenue - state.stats.totalRevenue)).toBeLessThan(state.history.samples.length);
    const visitors = state.history.samples.reduce((a, x) => a + x.visitors, 0);
    expect(Math.abs(visitors - state.stats.totalVisitors)).toBeLessThan(1);
  });

  it('is bounded (samples and days)', () => {
    const s = createInitialState(NOW);
    const r = computeOfflineProgress(s, NOW + 24 * H * 1000);
    const again = computeOfflineProgress(r.state, NOW + 48 * H * 1000);
    const third = computeOfflineProgress(again.state, NOW + 72 * H * 1000);
    expect(third.state.history.samples.length).toBe(BALANCE.history.maxSamples);
    expect(third.state.history.days.length).toBe(3);
    const json = JSON.stringify(third.state.history);
    expect(json.length).toBeLessThan(40_000);
  });

  it('days carry revenue and costs per category', () => {
    const s = createInitialState(NOW);
    const r = computeOfflineProgress(s, NOW + 24 * H * 1000);
    const day = r.state.history.days[0];
    expect(day).toBeDefined();
    const rev = Object.values(day.revenueBy).reduce((a, b) => a + b, 0);
    const cost = Object.values(day.costsBy).reduce((a, b) => a + b, 0);
    expect(Math.abs(rev - day.revenue)).toBeLessThan(5);
    expect(Math.abs(cost - day.costs)).toBeLessThan(10);
  });

  it('offline and online produce the same history (no double counting)', () => {
    const s = createInitialState(NOW);
    const online = advance(s, 3 * H, 1).state;
    const offline = computeOfflineProgress(s, NOW + 3 * H * 1000).state;
    expect(offline.history.samples.length).toBe(online.history.samples.length);
    for (let i = 0; i < online.history.samples.length; i++) {
      expect(Math.abs(offline.history.samples[i].revenue - online.history.samples[i].revenue) / online.history.samples[i].revenue).toBeLessThan(0.01);
    }
    // reloading at the same moment adds nothing
    const again = computeOfflineProgress(offline, NOW + 3 * H * 1000).state;
    expect(again.history).toEqual(offline.history);
  });

  it('survives a save round trip and drops broken entries', () => {
    const s = advance(createInitialState(NOW), H, 1).state;
    const parsed = parseSave(serializeSave(s, { appVersion: 't', sessionId: 'x', savedAt: NOW }), NOW);
    expect(parsed.ok && parsed.state.history).toEqual(s.history);
    const broken = { ...s, history: { samples: [{ t: 'x' }, null, s.history.samples[0]], days: 'nope', current: 5 } };
    const p2 = parseSave(JSON.stringify(broken), NOW);
    expect(p2.ok).toBe(true);
    if (p2.ok) {
      expect(p2.state.history.samples.length).toBe(1);
      expect(p2.state.history.days).toEqual([]);
    }
  });
});
