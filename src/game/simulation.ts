import { BALANCE } from './config/balance';
import { computeEconomy, snowTarget } from './economy';
import { nextCompletionIn, progressConstruction } from './construction';
import { cloneState } from './state';
import { emptyCostsBy, emptyRevenueBy, recordHistory } from './history';
import { checkMilestones } from './milestones';
import type { GameState, ProgressReport } from './types';

export function emptyReport(): ProgressReport {
  return {
    seconds: 0,
    visitors: 0,
    gross: 0,
    costs: 0,
    net: 0,
    revenueBy: emptyRevenueBy(),
    costsBy: emptyCostsBy(),
    completed: [],
    milestones: [],
  };
}

/**
 * Advance a (mutable) state by dt seconds. The step is split at the exact
 * completion time of construction projects, so a new facility earns (and
 * costs) money only from the moment it is finished – online and offline.
 */
export function stepMutable(state: GameState, dt: number, report: ProgressReport): void {
  if (!(dt > 0)) return;
  let left = dt;
  for (let guard = 0; guard < 64 && left > 1e-9; guard++) {
    const next = state.construction.projects.length > 0 ? nextCompletionIn(state) : Infinity;
    const sub = Math.min(left, next);
    if (sub > 0) stepEconomy(state, sub, report);
    if (state.construction.projects.length > 0) progressConstruction(state, sub, report, report.seconds);
    left -= sub;
  }
  if (left > 1e-9) stepEconomy(state, left, report);
  checkMilestones(state, report);
}

/**
 * Economy part of a step. Uses exact exponential relaxation for reputation
 * and snow so results are stable for any step size.
 */
function stepEconomy(state: GameState, dt: number, report: ProgressReport): void {
  const eco = computeEconomy(state);

  const visitors = (eco.visitorsPerHour * dt) / 3600;
  const gross = (eco.grossPerHour * dt) / 3600;
  const costs = (eco.costsPerHour * dt) / 3600;

  recordHistory(state.history, eco, state.simTime, dt);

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
  for (const r of eco.revenue) report.revenueBy[r.id] += (r.perHour * dt) / 3600;
  for (const c of eco.costs) report.costsBy[c.id] += (c.perHour * dt) / 3600;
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
