import { MILESTONES, type MilestoneCondition, type MilestoneDefinition } from './config/milestones';
import { UPGRADES } from './config/upgrades';
import { UPGRADE_IDS, type GameState, type ProgressReport } from './types';

/** Number of facilities of a build site (new installations, not upgrades/vehicles) that are built. */
export function builtFacilities(state: Pick<GameState, 'upgrades'>): number {
  let n = 0;
  for (const id of UPGRADE_IDS) if (UPGRADES[id].kind === 'facility' && state.upgrades[id] > 0) n++;
  return n;
}

function vehicleCount(state: Pick<GameState, 'upgrades'>): number {
  let n = 0;
  for (const id of UPGRADE_IDS) if (UPGRADES[id].kind === 'vehicle') n += state.upgrades[id];
  return n;
}

export function conditionProgress(state: GameState, c: MilestoneCondition): number {
  switch (c.kind) {
    case 'built':
      return Math.min(1, state.upgrades[c.id] / (c.level ?? 1));
    case 'anyBuilt':
      return c.ids.some((id) => state.upgrades[id] > 0) ? 1 : 0;
    case 'visitors':
      return Math.min(1, state.stats.totalVisitors / c.value);
    case 'reputation':
      return Math.min(1, state.reputation / c.value);
    case 'vehicles':
      return Math.min(1, vehicleCount(state) / c.value);
    case 'facilities':
      return Math.min(1, builtFacilities(state) / c.value);
  }
}

export function isMilestoneMet(state: GameState, m: MilestoneDefinition): boolean {
  return conditionProgress(state, m.condition) >= 1;
}

/** Records newly reached milestones (mutable) and lists them in the report. */
export function checkMilestones(state: GameState, report: ProgressReport | null): void {
  for (const m of MILESTONES) {
    if (state.milestones[m.id] !== undefined) continue;
    if (!isMilestoneMet(state, m)) continue;
    state.milestones[m.id] = state.simTime;
    report?.milestones.push(m.id);
  }
}

/** All milestones already met (used when an older save is migrated: recorded silently). */
export function metMilestones(state: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of MILESTONES) if (isMilestoneMet(state, m)) out[m.id] = state.simTime;
  return out;
}

export interface MilestoneView {
  def: MilestoneDefinition;
  reached: boolean;
  reachedAt: number | null;
  progress: number;
}

export function milestoneViews(state: GameState): MilestoneView[] {
  return MILESTONES.map((def) => {
    const at = state.milestones[def.id];
    return {
      def,
      reached: at !== undefined,
      reachedAt: at ?? null,
      progress: at !== undefined ? 1 : conditionProgress(state, def.condition),
    };
  });
}
