import { describe, expect, it } from 'vitest';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { computeEconomy } from '../../src/game/economy';
import { formatDuration } from '../../src/game/format';
import { stepMutable, emptyReport } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import { getUpgradeInfo, previewUpgrade, purchaseUpgrade } from '../../src/game/upgrades';
import type { GameState, UpgradeId } from '../../src/game/types';

/**
 * Simulates an "efficient" idle player who always saves for the upgrade with
 * the best long-term net income gain per CHF. Checks pacing targets.
 */
function bestUpgrade(state: GameState): UpgradeId | null {
  let best: UpgradeId | null = null;
  let bestScore = -Infinity;
  for (const id of UPGRADE_ORDER) {
    const info = getUpgradeInfo(state, id);
    if (info.status === 'locked' || info.status === 'max_level' || info.cost === null) continue;
    const p = previewUpgrade(state, id);
    // value unlocks a little so the player explores the tree
    const gain = p.steadyAfter.netPerHour - p.steadyBefore.netPerHour + (state.upgrades[id] === 0 ? 400 : 0);
    const score = gain / info.cost;
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

function simulatePlayer(totalSeconds: number, step = 2) {
  let state = createInitialState(0);
  const report = emptyReport();
  const purchases: { t: number; id: UpgradeId; level: number }[] = [];
  let minNet = Infinity;
  for (let t = 0; t < totalSeconds; t += step) {
    let target = bestUpgrade(state);
    while (target && getUpgradeInfo(state, target).status === 'available') {
      const r = purchaseUpgrade(state, target);
      if (!r.ok) break;
      state = r.state;
      purchases.push({ t, id: target, level: state.upgrades[target] });
      target = bestUpgrade(state);
    }
    stepMutable(state, step, report);
    minNet = Math.min(minNet, computeEconomy(state).netPerHour);
  }
  return { state, purchases, minNet };
}

describe('balancing', () => {
  const run = simulatePlayer(10 * 3600);
  const timeOf = (n: number) => run.purchases[n - 1]?.t ?? Infinity;

  if (process.env.BALANCE_REPORT) {
    const eco = computeEconomy(run.state);
    console.log('--- Balancing report (efficient player, 10 h) ---');
    for (const n of [1, 2, 3, 5, 10, 15, 20, 30, 40, 50, 60]) {
      console.log(`purchase #${n}: ${Number.isFinite(timeOf(n)) ? formatDuration(timeOf(n)) : 'not reached'}`);
    }
    for (const id of ['chairlift', 'blue_piste'] as const) {
      const times = run.purchases.filter((p) => p.id === id).map((p) => formatDuration(p.t));
      console.log(`${id} levels bought at: ${times.join(', ') || 'never'}`);
    }
    const maxedAt = run.purchases.length ? run.purchases[run.purchases.length - 1].t : 0;
    console.log('last purchase at', formatDuration(maxedAt), 'total purchases', run.purchases.length);
    console.log('levels after 10h', run.state.upgrades);
    console.log('net/h after 10h', Math.round(eco.netPerHour), 'visitors/h', Math.round(eco.visitorsPerHour), 'rep', run.state.reputation.toFixed(1));
    console.log('min net/h', Math.round(run.minNet));
  }

  it('first upgrade is affordable right away', () => {
    expect(timeOf(1)).toBe(0);
  });

  it('second upgrade comes within three minutes', () => {
    expect(timeOf(2)).toBeLessThanOrEqual(180);
  });

  it('ten upgrades within the first 45 minutes', () => {
    expect(timeOf(10)).toBeLessThanOrEqual(45 * 60);
  });

  it('content lasts beyond the first session (not everything maxed after 3 h)', () => {
    expect(run.purchases.filter((p) => p.t <= 3 * 3600).length).toBeLessThan(60);
  });

  it('the chairlift is the first larger investment (bought after 30 min, within 2 h)', () => {
    const first = run.purchases.find((p) => p.id === 'chairlift');
    expect(first).toBeDefined();
    expect(first!.t).toBeGreaterThan(30 * 60);
    expect(first!.t).toBeLessThan(2 * 3600);
  });

  it('the blue piste follows the chairlift', () => {
    const chair = run.purchases.find((p) => p.id === 'chairlift');
    const blue = run.purchases.find((p) => p.id === 'blue_piste');
    expect(blue && chair && blue.t >= chair.t).toBe(true);
  });

  it('full expansion takes longer than five hours of play', () => {
    const totalLevels = Object.values(run.state.upgrades).reduce((a, b) => a + b, 0);
    const maxLevels = UPGRADE_ORDER.reduce((sum, id) => sum + UPGRADES[id].maxLevel, 0);
    const doneAt = totalLevels === maxLevels ? run.purchases[run.purchases.length - 1].t : Infinity;
    expect(doneAt).toBeGreaterThan(5 * 3600);
  });

  it('the resort never operates at a loss for an efficient player', () => {
    expect(run.minNet).toBeGreaterThan(0);
  });
});
