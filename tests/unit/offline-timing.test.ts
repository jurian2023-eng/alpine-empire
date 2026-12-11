/**
 * Timing limit of the plain offline calculation (Phase 01–04 test, moved here
 * unchanged in Phase 05).
 *
 * `npm test` runs the timing files after all other tests, one file at a time:
 * since Phase 05 the regular suite contains long simulations (autopilot,
 * 14-day long-term test) that occupy every core while the other files run.
 * A single cold measurement taken next to them showed 590–620 ms on GitHub,
 * the same code alone stays well below the limit. The limit itself is
 * unchanged: 500 ms for 24 h from a fresh game, cold first run.
 */
import { describe, expect, it } from 'vitest';
import { computeOfflineProgress } from '../../src/game/offline';
import { createInitialState } from '../../src/game/state';

const NOW = 1_700_000_000_000;
const HOUR = 3600 * 1000;

describe('offline progress', () => {
  it('computes 24 hours quickly', () => {
    const s = createInitialState(NOW);
    const t0 = performance.now();
    computeOfflineProgress(s, NOW + 24 * HOUR);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
