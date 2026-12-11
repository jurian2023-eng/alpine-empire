import { describe, expect, it } from 'vitest';
import { STAGES } from '../../src/game/config/progression';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { computeEconomy } from '../../src/game/economy';
import { operations } from '../../src/game/operations';
import { progressionStatus } from '../../src/game/progression';
import { createInitialState } from '../../src/game/state';
import type { UpgradeLevels } from '../../src/game/types';

const NOW = 1_700_000_000_000;

describe('progression stages', () => {
  it('a new resort is a village lift with the family resort as next goal', () => {
    const p = progressionStatus(createInitialState(NOW));
    expect(p.current.id).toBe('village');
    expect(p.next?.id).toBe('family');
    expect(p.goals.length).toBe(3);
    expect(p.goals.every((g) => !g.done)).toBe(true);
  });

  it('stages are reached in order and planned stages are never reached', () => {
    const s = createInitialState(NOW);
    const full = Object.fromEntries(UPGRADE_ORDER.map((id) => [id, UPGRADES[id].maxLevel])) as UpgradeLevels;
    const done = { ...s, upgrades: full, reputation: 95, stats: { ...s.stats, totalVisitors: 1e8 } };
    const p = progressionStatus(done);
    expect(p.current.id).toBe('complete');
    expect(p.next?.planned).toBe(true);
    expect(p.goals).toEqual([]);
    // a gap in an earlier stage stops the progression there
    const gap = { ...done, reputation: 50 };
    expect(progressionStatus(gap).current.id).toBe('family');
  });

  it('defines early, mid, late and future stages', () => {
    expect(new Set(STAGES.map((s) => s.phase))).toEqual(new Set(['early', 'mid', 'late', 'future']));
  });
});

describe('automatic operations', () => {
  it('lists every process; built ones are active', () => {
    const s = createInitialState(NOW);
    const ops = operations(s, computeEconomy(s));
    expect(ops.find((o) => o.id === 'lifts')!.active).toBe(true);
    expect(ops.find((o) => o.id === 'kiosk')!.active).toBe(false);
    const later = { ...s, upgrades: { ...s.upgrades, kiosk: 1 } };
    expect(operations(later, computeEconomy(later)).find((o) => o.id === 'kiosk')!.active).toBe(true);
  });
});
