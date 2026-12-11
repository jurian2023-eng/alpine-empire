import { BALANCE } from './config/balance';
import { UPGRADES } from './config/upgrades';
import type { ConstructionProject, GameState, ProgressReport, UpgradeId, UpgradeLevels } from './types';

/**
 * Construction projects. Facilities and vehicles are not built instantly:
 * ordering pays the price and creates a project; the simulation advances
 * the project with simulated time (online and offline alike) and raises the
 * level exactly once when it is finished. The economy only sees built levels,
 * so a facility earns and costs money from its completion time on.
 *
 * Facilities need a construction crew (BALANCE.construction.crews, +1 with
 * the workshop); further orders wait in line ("geplant"). Vehicles are
 * delivered in parallel and need no crew.
 */

export function crewCount(state: Pick<GameState, 'upgrades'>): number {
  const c = BALANCE.construction;
  return c.crews + (state.upgrades.workshop >= c.workshopCrewLevel ? 1 : 0);
}

/** Build (or delivery) time in seconds for the step currentLevel → currentLevel + 1. */
export function buildSeconds(id: UpgradeId, currentLevel: number): number {
  const def = UPGRADES[id];
  if (def.kind === 'upgrade' || !def.buildMinutes) return 0;
  const growth = def.kind === 'vehicle' ? 1 : (def.buildGrowth ?? BALANCE.construction.buildGrowth);
  return Math.round(def.buildMinutes * 60 * Math.pow(growth, Math.max(0, currentLevel)));
}

export function projectFor(state: Pick<GameState, 'construction'>, id: UpgradeId): ConstructionProject | undefined {
  return state.construction.projects.find((p) => p.id === id);
}

/** Built level plus a running or planned project. */
export function plannedLevel(state: Pick<GameState, 'upgrades' | 'construction'>, id: UpgradeId): number {
  return projectFor(state, id)?.toLevel ?? state.upgrades[id];
}

export function plannedLevels(state: Pick<GameState, 'upgrades' | 'construction'>): UpgradeLevels {
  if (state.construction.projects.length === 0) return state.upgrades;
  const levels = { ...state.upgrades };
  for (const p of state.construction.projects) levels[p.id] = Math.max(levels[p.id], p.toLevel);
  return levels;
}

/** Indices of the projects that are being worked on right now. */
export function activeProjects(state: Pick<GameState, 'upgrades' | 'construction'>): boolean[] {
  let crews = crewCount(state);
  return state.construction.projects.map((p) => {
    if (UPGRADES[p.id].kind === 'vehicle') return true;
    if (crews > 0) {
      crews -= 1;
      return true;
    }
    return false;
  });
}

export type ProjectStatus = 'building' | 'planned';

export interface ProjectView {
  project: ConstructionProject;
  status: ProjectStatus;
  /** 0 … 1 */
  progress: number;
  /** Seconds until finished (for planned projects: including the wait for a crew). */
  remaining: number;
}

/** Projects with status and an estimate of the time left (pure). */
export function projectViews(state: Pick<GameState, 'upgrades' | 'construction'>): ProjectView[] {
  const active = activeProjects(state);
  const crews = crewCount(state);
  // Estimate queue times: a planned project starts when the earliest crew is free.
  const crewFree: number[] = [];
  state.construction.projects.forEach((p, i) => {
    if (active[i] && UPGRADES[p.id].kind !== 'vehicle') crewFree.push(p.duration - p.progress);
  });
  while (crewFree.length < crews) crewFree.push(0);
  return state.construction.projects.map((project, i) => {
    const left = Math.max(0, project.duration - project.progress);
    let remaining = left;
    if (!active[i]) {
      crewFree.sort((a, b) => a - b);
      const start = crewFree.shift() ?? 0;
      remaining = start + left;
      crewFree.push(remaining);
    }
    return {
      project,
      status: active[i] ? 'building' : 'planned',
      progress: project.duration > 0 ? Math.min(1, project.progress / project.duration) : 1,
      remaining,
    };
  });
}

/** Seconds until the next active project finishes (Infinity if none). */
export function nextCompletionIn(state: GameState): number {
  const active = activeProjects(state);
  let next = Infinity;
  state.construction.projects.forEach((p, i) => {
    if (active[i]) next = Math.min(next, Math.max(0, p.duration - p.progress));
  });
  return next;
}

/**
 * Advances the active projects by dt seconds (mutable). Finished projects
 * raise their level once and are removed; `at` is recorded in the report.
 * Callers split their steps at completion times (nextCompletionIn), so a
 * project never finishes in the middle of an economy step.
 */
export function progressConstruction(state: GameState, dt: number, report: ProgressReport | null, at: number): boolean {
  const projects = state.construction.projects;
  if (projects.length === 0) return false;
  const active = activeProjects(state);
  const keep: ConstructionProject[] = [];
  let completed = false;
  projects.forEach((p, i) => {
    const next = active[i] ? { ...p, progress: Math.min(p.duration, p.progress + dt) } : p;
    if (next.progress >= next.duration - 1e-6) {
      // Exactly once: the level only ever moves to toLevel, never beyond.
      state.upgrades[p.id] = Math.max(state.upgrades[p.id], Math.min(UPGRADES[p.id].maxLevel, p.toLevel));
      report?.completed.push({ id: p.id, level: p.toLevel, at });
      completed = true;
    } else keep.push(next);
  });
  state.construction = { projects: keep };
  return completed;
}

/**
 * Advances only the construction (no income, no costs, no weather) – used
 * for the part of a long absence beyond the offline limit: crews keep
 * working, but the resort earns nothing for time that is not credited.
 */
export function advanceConstructionOnly(state: GameState, seconds: number, report: ProgressReport, atOffset: number, speed = 1): void {
  let left = seconds;
  let elapsed = 0;
  for (let guard = 0; guard < 256 && left > 1e-9 && state.construction.projects.length > 0; guard++) {
    const next = nextCompletionIn(state) / speed;
    const sub = Math.min(left, next);
    elapsed += sub;
    progressConstruction(state, sub * speed, report, atOffset + elapsed);
    left -= sub;
  }
}

/** Compact project list for the world view: progress 0 … 1 and whether a crew works on it. */
export function projectSnapshots(state: Pick<GameState, 'upgrades' | 'construction'>): { id: UpgradeId; toLevel: number; progress: number; active: boolean }[] {
  const active = activeProjects(state);
  return state.construction.projects.map((p, i) => ({
    id: p.id,
    toLevel: p.toLevel,
    progress: p.duration > 0 ? Math.min(1, p.progress / p.duration) : 1,
    active: active[i],
  }));
}
