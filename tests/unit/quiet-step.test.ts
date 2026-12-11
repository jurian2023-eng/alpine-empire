import { afterEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { computeOfflineProgress } from '../../src/game/offline';
import { createInitialState } from '../../src/game/state';
import type { GameState } from '../../src/game/types';

/**
 * Phase 06: in settled stretches `advance()` takes steps of up to
 * BALANCE.quietStep (60 s) instead of 1 s. This is NOT bit-identical with
 * 1-s steps (CLAUDE.md asks that of pure optimisations) – it is part of the
 * Phase 06 simulation and needed for the 500 ms offline limit. This test pins
 * how close it stays to the fine calculation (docs/TEST_REPORT.md P6.4).
 */
const NOW = 1_800_000_000_000;
const tunable = BALANCE as unknown as { quietStep: number };
const QUIET = tunable.quietStep;
afterEach(() => {
  tunable.quietStep = QUIET;
});

function resort(level: (max: number) => number, money: number, reputation: number): GameState {
  const s = createInitialState(NOW);
  for (const id of UPGRADE_ORDER) s.upgrades[id] = level(UPGRADES[id].maxLevel);
  s.money = money;
  s.reputation = reputation;
  return s;
}

function both(s: GameState, hours: number): [GameState, GameState] {
  tunable.quietStep = QUIET;
  const quiet = computeOfflineProgress(s, s.lastTickAt + hours * 3_600_000).state;
  tunable.quietStep = 0; // every step 1 s
  const fine = computeOfflineProgress(s, s.lastTickAt + hours * 3_600_000).state;
  tunable.quietStep = QUIET;
  return [quiet, fine];
}

describe('quiet steps (up to 60 s) against 1-s steps', () => {
  const cases: [string, GameState][] = [
    ['new game', createInitialState(NOW)],
    ['mid resort', resort((m) => Math.min(2, m), 5e6, 70)],
    ['full resort', resort((m) => m, 1e8, 90)],
  ];
  for (const [name, s] of cases) {
    it(`${name}, 12 h offline: income within 0.01 %, reputation and snow practically equal`, () => {
      const [quiet, fine] = both(s, 12);
      expect(quietStepIsOn()).toBe(true);
      expect(Math.abs((quiet.money - s.money) / (fine.money - s.money) - 1)).toBeLessThan(1e-4);
      expect(Math.abs(quiet.reputation - fine.reputation)).toBeLessThan(0.01);
      for (let z = 0; z < 3; z++) expect(Math.abs(quiet.world.snow[z] - fine.world.snow[z])).toBeLessThan(0.01);
      expect(quiet.upgrades).toEqual(fine.upgrades);
      expect(quiet.simTime).toBeCloseTo(fine.simTime, 6);
    }, 60_000);
  }
});

function quietStepIsOn(): boolean {
  return tunable.quietStep === QUIET && QUIET > BALANCE.simStep;
}
