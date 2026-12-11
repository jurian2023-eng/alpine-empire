import { recommendUpgrade, withPriceFactor } from '../../src/game/analysis';
import { economyOf } from '../../src/game/management';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import type { GameState, UpgradeId } from '../../src/game/types';
import { getUpgradeInfo, purchaseUpgrade } from '../../src/game/upgrades';

/**
 * Player strategies for long-term balancing. Everything runs through the real
 * game code: online play via advance(), absences via computeOfflineProgress()
 * (incl. the 24 h cap), purchases via purchaseUpgrade().
 */
export interface Strategy {
  id: string;
  label: string;
  /** Seconds between two visits (0 = always online). */
  checkInEvery: number;
  /** Seconds played online per visit. */
  sessionSeconds: number;
  priceFactor: number;
  buys: boolean;
}

export const STRATEGIES: Strategy[] = [
  { id: 'active', label: 'Aktiv, immer online, kauft sofort die beste Investition', checkInEvery: 0, sessionSeconds: 0, priceFactor: 1, buys: true },
  { id: 'checkin8h', label: 'Schaut alle 8 h für 10 Min vorbei', checkInEvery: 8 * 3600, sessionSeconds: 600, priceFactor: 1, buys: true },
  { id: 'daily', label: 'Schaut einmal täglich für 10 Min vorbei', checkInEvery: 24 * 3600, sessionSeconds: 600, priceFactor: 1, buys: true },
  { id: 'weekly', label: 'Schaut einmal pro Woche vorbei (Offline-Grenze 24 h)', checkInEvery: 7 * 24 * 3600, sessionSeconds: 600, priceFactor: 1, buys: true },
  { id: 'priceMax', label: 'Aktiv, Höchstpreis (150 %)', checkInEvery: 0, sessionSeconds: 0, priceFactor: 1.5, buys: true },
  { id: 'priceMin', label: 'Aktiv, Tiefstpreis (70 %)', checkInEvery: 0, sessionSeconds: 0, priceFactor: 0.7, buys: true },
  { id: 'idle', label: 'Kauft nie etwas (nur Grundbetrieb)', checkInEvery: 8 * 3600, sessionSeconds: 60, priceFactor: 1, buys: false },
];

export interface Snapshot {
  t: number;
  money: number;
  levels: number;
  purchases: number;
  netPerHour: number;
  visitorsPerHour: number;
  reputation: number;
  satisfaction: number;
  invested: number;
}

export interface StrategyRun {
  strategy: Strategy;
  state: GameState;
  purchases: { t: number; id: UpgradeId; level: number; cost: number }[];
  snapshots: Snapshot[];
  minNet: number;
  /** Highest net per hour seen (the resort's best season). */
  maxNet: number;
  /** Lowest balance at any check (never in debt = solvent). */
  minMoney: number;
  maxMoney: number;
  /** Time at which every level was bought (Infinity if never). */
  completedAt: number;
}

const T0 = 1_700_000_000_000;

function levelsOf(state: GameState): number {
  return Object.values(state.upgrades).reduce((a, b) => a + b, 0);
}

function cheapestAvailable(state: GameState): UpgradeId | null {
  let best: UpgradeId | null = null;
  let bestCost = Infinity;
  for (const id of Object.keys(state.upgrades) as UpgradeId[]) {
    const info = getUpgradeInfo(state, id);
    // only levels that can be bought at all (not locked, maxed, under construction or without a free slot)
    if ((info.status !== 'available' && info.status !== 'insufficient_funds') || info.cost === null) continue;
    if (info.cost < bestCost) {
      bestCost = info.cost;
      best = id;
    }
  }
  return best;
}

/** Buy recommended upgrades while affordable. Returns spent amount. */
function buyAll(state: GameState, t: number, run: StrategyRun): GameState {
  for (let guard = 0; guard < 200; guard++) {
    // The best investment; if nothing pays off any more, a completionist
    // still buys the cheapest remaining level.
    const target = recommendUpgrade(state) ?? cheapestAvailable(state);
    if (!target || getUpgradeInfo(state, target).status !== 'available') break;
    const r = purchaseUpgrade(state, target);
    if (!r.ok) break;
    state = r.state;
    run.purchases.push({ t, id: target, level: state.upgrades[target], cost: r.cost });
  }
  return state;
}

export function runStrategy(strategy: Strategy, totalSeconds: number, checkpoints: number[], maxLevels: number, step = 5): StrategyRun {
  let state = withPriceFactor(createInitialState(T0), strategy.priceFactor);
  const run: StrategyRun = { strategy, state, purchases: [], snapshots: [], minNet: Infinity, maxNet: -Infinity, minMoney: Infinity, maxMoney: 0, completedAt: Infinity };
  let invested = 0;
  const pending = [...checkpoints].sort((a, b) => a - b);
  let t = 0;
  const snap = (at: GameState = state) => {
    const eco = economyOf(at);
    invested = run.purchases.reduce((s, p) => s + p.cost, 0);
    run.snapshots.push({
      t,
      money: at.money,
      levels: levelsOf(at),
      purchases: run.purchases.length,
      netPerHour: eco.netPerHour,
      visitorsPerHour: eco.visitorsPerHour,
      reputation: at.reputation,
      satisfaction: eco.satisfaction,
      invested,
    });
  };
  const track = () => {
    const net = economyOf(state).netPerHour;
    run.minNet = Math.min(run.minNet, net);
    run.maxNet = Math.max(run.maxNet, net);
    run.minMoney = Math.min(run.minMoney, state.money);
    run.maxMoney = Math.max(run.maxMoney, state.money);
    if (run.completedAt === Infinity && levelsOf(state) >= maxLevels) run.completedAt = t;
  };
  const onlineFor = (seconds: number) => {
    let left = seconds;
    while (left > 0 && t < totalSeconds) {
      const dt = Math.min(step, left, totalSeconds - t, pending.length ? Math.max(step, pending[0] - t) : Infinity);
      if (strategy.buys) state = buyAll(state, t, run);
      const r = advance(state, dt, dt);
      state = r.state;
      state.lastTickAt += dt * 1000;
      state.stats.onlineSeconds += dt;
      t += dt;
      left -= dt;
      track();
      while (pending.length && t >= pending[0]) {
        pending.shift();
        snap();
      }
    }
  };

  if (strategy.checkInEvery === 0) {
    onlineFor(totalSeconds);
  } else {
    while (t < totalSeconds) {
      onlineFor(strategy.sessionSeconds);
      if (strategy.buys) state = buyAll(state, t, run);
      // absent until the next visit – credited by the real offline code
      const away = Math.min(strategy.checkInEvery - strategy.sessionSeconds, totalSeconds - t);
      if (away <= 0) continue;
      // One absence = one offline calculation (the 24 h cap applies to the
      // whole absence). Checkpoints inside it show what the player would see
      // if he returned at exactly that moment.
      const start = state;
      const tStart = t;
      while (pending.length && pending[0] <= tStart + away) {
        const cp = pending.shift()!;
        t = cp;
        snap(computeOfflineProgress(start, start.lastTickAt + (cp - tStart) * 1000).state);
      }
      state = computeOfflineProgress(start, start.lastTickAt + away * 1000).state;
      t = tStart + away;
      track();
    }
  }
  run.state = state;
  return run;
}
