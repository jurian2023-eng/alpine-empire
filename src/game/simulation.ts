import { BALANCE } from './config/balance';
import { computeEconomy, snowTarget } from './economy';
import { nextCompletionIn, progressConstruction } from './construction';
import { cloneState } from './state';
import { emptyCostsBy, emptyRevenueBy, recordHistory } from './history';
import { checkMilestones } from './milestones';
import { constructionSpeed, emptyManagementReport, managementStatics, modifiersFrom, nextTrainingIn, progressTraining, stepCondition, type ManagementStatics } from './management';
import { nextDecisionIn, runAutopilot, type AutopilotMode } from './autopilot';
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
    management: emptyManagementReport(),
    start: null,
    end: null,
  };
}

/**
 * Advance a (mutable) state by dt seconds. The step is split at the exact
 * times of events – a construction project or training finishes, the
 * autopilot decides – so a new facility earns (and costs) money only from
 * the moment it is finished and the autopilot only spends money that was
 * already earned, online and offline alike.
 * `autopilot`: which autopilot setting applies ('online' while playing,
 * 'offline' in the offline calculation, null = never decide).
 */
export function stepMutable(
  state: GameState,
  dt: number,
  report: ProgressReport,
  autopilot: AutopilotMode | null = null,
  cache: StepCache = { statics: null },
): void {
  if (!(dt > 0)) return;
  let left = dt;
  for (let guard = 0; guard < 64 && left > 1e-9; guard++) {
    const building = state.construction.projects.length > 0;
    const training = state.management.training.length > 0;
    const speed = building ? constructionSpeed(state) : 1;
    const nextBuild = building ? nextCompletionIn(state) / speed : Infinity;
    const nextTraining = training ? nextTrainingIn(state) : Infinity;
    const nextDecision = autopilot ? nextDecisionIn(state, autopilot) : Infinity;
    const sub = Math.min(left, nextBuild, nextTraining, nextDecision);
    if (sub > 0) stepEconomy(state, sub, report, cache);
    // Levels, staff, managers, programs or the plan may change here: the
    // management statics are computed again for the next economy step.
    if (building && progressConstruction(state, sub * speed, report, report.seconds)) cache.statics = null;
    if (training && progressTraining(state, sub, report.management, report.seconds)) cache.statics = null;
    if (autopilot && nextDecision - sub <= 1e-9) {
      runAutopilot(state, report.management, autopilot);
      cache.statics = null;
    }
    left -= sub;
  }
  if (left > 1e-9) stepEconomy(state, left, report, cache);
  checkMilestones(state, report);
}

/**
 * Management statics of a simulation run (see ManagementStatics): valid
 * until an event inside the run changes levels or the management. A new
 * run (advance) starts empty, so changes between runs – a purchase by the
 * player, an import – are always picked up.
 */
export interface StepCache {
  statics: ManagementStatics | null;
}

/**
 * Economy part of a step. Uses exact exponential relaxation for reputation
 * and snow so results are stable for any step size.
 */
function stepEconomy(state: GameState, dt: number, report: ProgressReport, cache: StepCache): void {
  const st = (cache.statics ??= managementStatics(state));
  const mods = modifiersFrom(state, st);
  const eco = computeEconomy(state, mods);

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

  stepCondition(state, dt, eco.liftLoad, mods, st);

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
  autopilot: AutopilotMode | null = null,
): { state: GameState; report: ProgressReport } {
  const next = cloneState(state);
  const report = emptyReport();
  if (!(seconds > 0) || !Number.isFinite(seconds)) return { state: next, report };
  const step = Math.max(1e-3, maxStep);
  let remaining = seconds;
  const cache: StepCache = { statics: null };
  while (remaining > 1e-9) {
    const dt = Math.min(step, remaining);
    stepMutable(next, dt, report, autopilot, cache);
    remaining -= dt;
  }
  return { state: next, report };
}
