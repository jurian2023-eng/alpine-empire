import { BALANCE } from './config/balance';
import { advanceConstructionOnly } from './construction';
import { constructionSpeed, economyOf, headcount, progressTraining } from './management';
import { advance, emptyReport } from './simulation';
import { cloneState } from './state';
import type { GameState, ProgressReport, ReportSnapshot } from './types';

export type OfflineAnomaly = 'none' | 'invalid_timestamp' | 'clock_backwards';

export interface OfflineResult {
  state: GameState;
  report: ProgressReport;
  /** Real time that passed since lastTickAt (ms, never negative). */
  elapsedMs: number;
  /** Seconds that were actually credited (after cap & efficiency). */
  creditedSeconds: number;
  capped: boolean;
  anomaly: OfflineAnomaly;
}

export interface OfflineOptions {
  maxSeconds?: number;
  efficiency?: number;
  maxSteps?: number;
}

/**
 * Calculates progress for the time between state.lastTickAt and `now`.
 *
 * Guarantees:
 *  - Never relies on background timers – only on stored timestamps.
 *  - Invalid or future timestamps yield zero progress (no penalty, no bonus).
 *  - Long absences are capped (default 24 h). Construction continues for the
 *    whole absence (it is real time), income only for the credited part.
 *  - The returned state has lastTickAt = now, so applying the result and
 *    calculating again for the same `now` yields zero additional progress
 *    (protection against double credits on reload).
 */
export function computeOfflineProgress(state: GameState, now: number, options: OfflineOptions = {}): OfflineResult {
  const maxSeconds = options.maxSeconds ?? BALANCE.offline.maxSeconds;
  const efficiency = Math.min(1, Math.max(0, options.efficiency ?? BALANCE.offline.efficiency));
  const maxSteps = options.maxSteps ?? BALANCE.maxOfflineSteps;

  if (!Number.isFinite(now)) {
    return { state: cloneState(state), report: emptyReport(), elapsedMs: 0, creditedSeconds: 0, capped: false, anomaly: 'invalid_timestamp' };
  }

  const last = state.lastTickAt;
  if (!Number.isFinite(last) || last <= 0) {
    const fixed = cloneState(state);
    fixed.lastTickAt = now;
    return { state: fixed, report: emptyReport(), elapsedMs: 0, creditedSeconds: 0, capped: false, anomaly: 'invalid_timestamp' };
  }

  const elapsedMs = now - last;
  if (elapsedMs < 0) {
    // Device clock moved backwards: grant nothing, re-anchor to now.
    const fixed = cloneState(state);
    fixed.lastTickAt = now;
    return { state: fixed, report: emptyReport(), elapsedMs: 0, creditedSeconds: 0, capped: false, anomaly: 'clock_backwards' };
  }

  const elapsedSeconds = elapsedMs / 1000;
  const capped = elapsedSeconds > maxSeconds;
  const creditedSeconds = Math.min(elapsedSeconds, maxSeconds) * efficiency;

  const step = Math.max(BALANCE.simStep, creditedSeconds / maxSteps);
  // The autopilot decides during the absence only if the player allowed it.
  const { state: next, report } = advance(state, creditedSeconds, step, 'offline');
  // Beyond the credited time the crews keep working (real time passed), but
  // the resort earns nothing for it: completions there bring no income yet.
  // Trainings finish as well; the autopilot does not act in this part.
  const uncredited = elapsedSeconds - creditedSeconds;
  if (uncredited > 0 && next.construction.projects.length > 0) advanceConstructionOnly(next, uncredited, report, creditedSeconds, constructionSpeed(next));
  if (uncredited > 0 && next.management.training.length > 0) progressTraining(next, uncredited, report.management, creditedSeconds);
  next.lastTickAt = now;
  next.stats.offlineSeconds += creditedSeconds;
  report.start = snapshot(state);
  report.end = snapshot(next);

  return { state: next, report, elapsedMs, creditedSeconds, capped, anomaly: 'none' };
}

/** Key figures of a resort for the before/after part of the report. */
export function snapshot(state: GameState): ReportSnapshot {
  const eco = economyOf(state);
  const team = headcount(state.upgrades, state.management);
  return {
    money: state.money,
    reputation: state.reputation,
    visitorsPerHour: eco.visitorsPerHour,
    satisfaction: eco.satisfaction,
    extraStaff: team.extra,
    managers: team.managers,
  };
}
