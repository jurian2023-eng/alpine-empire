import { BALANCE } from './config/balance';
import { computeEconomy, snowTarget } from './economy';
import { cloneState } from './state';
import type { GameState, ProgressReport } from './types';

export function emptyReport(): ProgressReport {
  return { seconds: 0, visitors: 0, gross: 0, costs: 0, net: 0 };
}

/**
 * Advance a (mutable) state by dt seconds. Uses exact exponential relaxation
 * for reputation and snow so results are stable for any step size.
 */
export function stepMutable(state: GameState, dt: number, report: ProgressReport): void {
  if (!(dt > 0)) return;
  const eco = computeEconomy(state);

  const visitors = (eco.visitorsPerHour * dt) / 3600;
  const gross = (eco.grossPerHour * dt) / 3600;
  const costs = (eco.costsPerHour * dt) / 3600;

  state.money += gross - costs;
  state.stats.totalVisitors += visitors;
  state.stats.totalRevenue += gross;
  state.stats.totalCosts += costs;

  const repBlend = 1 - Math.exp(-dt / BALANCE.reputationTau);
  state.reputation += (eco.reputationTarget - state.reputation) * repBlend;

  const snowBlend = 1 - Math.exp(-dt / BALANCE.snow.tau);
  const target = snowTarget(state.simTime + dt / 2, state.upgrades);
  state.snowDepth += (target - state.snowDepth) * snowBlend;

  state.simTime += dt;

  report.seconds += dt;
  report.visitors += visitors;
  report.gross += gross;
  report.costs += costs;
  report.net += gross - costs;
}

/**
 * Advance a copy of the state by `seconds`, split into steps no larger than
 * `maxStep`. Returns the new state and an aggregated report.
 */
export function advance(
  state: GameState,
  seconds: number,
  maxStep: number = BALANCE.simStep,
): { state: GameState; report: ProgressReport } {
  const next = cloneState(state);
  const report = emptyReport();
  if (!(seconds > 0) || !Number.isFinite(seconds)) return { state: next, report };
  const step = Math.max(1e-3, maxStep);
  let remaining = seconds;
  while (remaining > 1e-9) {
    const dt = Math.min(step, remaining);
    stepMutable(next, dt, report);
    remaining -= dt;
  }
  return { state: next, report };
}
