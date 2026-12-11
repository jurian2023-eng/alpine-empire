import { BALANCE } from './config/balance';
import { UPGRADE_ORDER, UPGRADES } from './config/upgrades';
import { activeProjects, buildSeconds, plannedLevel, plannedLevels, projectFor } from './construction';
import { fleetOf } from './economy';
import { economyOf, steadyEconomyOf } from './management';
import { cloneState } from './state';
import type { ConstructionProject, Economy, GameState, UpgradeId } from './types';

/**
 * Price of the next level. Early levels follow the upgrade's own growth; from
 * BALANCE.lateGame.fromLevel on every level gets an extra factor, so the late
 * game scales with the much larger income of a developed resort.
 */
export function upgradeCost(id: UpgradeId, currentLevel: number): number {
  const def = UPGRADES[id];
  const late = BALANCE.lateGame;
  const lateLevels = Math.max(0, currentLevel - late.fromLevel + 1);
  return Math.round(def.baseCost * Math.pow(def.costGrowth, currentLevel) * Math.pow(late.costGrowth, lateLevels));
}

export type UpgradeStatus =
  | 'available'
  | 'insufficient_funds'
  | 'locked'
  | 'max_level'
  /** A project for the next level is running or waiting for a crew. */
  | 'in_construction'
  /** Vehicles: every parking slot is taken – the vehicle hall needs expanding. */
  | 'no_slot'
  /** Too many projects queued. */
  | 'queue_full';

export type UnmetRequirement =
  | { kind: 'level'; id: UpgradeId; level: number; have: number }
  | { kind: 'reputation'; value: number; have: number }
  | { kind: 'visitors'; value: number; have: number };

export interface UpgradeInfo {
  id: UpgradeId;
  /** Built level. */
  level: number;
  maxLevel: number;
  cost: number | null;
  status: UpgradeStatus;
  missingMoney: number;
  /** Build or delivery time of the next level (s); 0 = instant upgrade. */
  buildSeconds: number;
  project: ConstructionProject | null;
  unmet: UnmetRequirement[];
}

/**
 * Requirements that are not met yet. Facilities under construction count as
 * built here, so a piste can be planned while its lift is still being built.
 */
export function unmetRequirements(state: GameState, id: UpgradeId): UnmetRequirement[] {
  const def = UPGRADES[id];
  const out: UnmetRequirement[] = [];
  for (const req of def.requires ?? []) {
    const have = plannedLevel(state, req.id);
    if (have < req.level) out.push({ kind: 'level', id: req.id, level: req.level, have });
  }
  if (def.unlock?.reputation !== undefined && state.reputation < def.unlock.reputation) {
    out.push({ kind: 'reputation', value: def.unlock.reputation, have: state.reputation });
  }
  if (def.unlock?.visitors !== undefined && state.stats.totalVisitors < def.unlock.visitors) {
    out.push({ kind: 'visitors', value: def.unlock.visitors, have: state.stats.totalVisitors });
  }
  return out;
}

export function isUnlocked(state: GameState, id: UpgradeId): boolean {
  return unmetRequirements(state, id).length === 0;
}

/** Vehicles already delivered or on order. */
function plannedVehicles(state: GameState): number {
  return fleetOf(plannedLevels(state)).vehicles;
}

export function getUpgradeInfo(state: GameState, id: UpgradeId): UpgradeInfo {
  const def = UPGRADES[id];
  const level = state.upgrades[id];
  const project = projectFor(state, id) ?? null;
  const base = { id, level, maxLevel: def.maxLevel, missingMoney: 0, project, unmet: [] as UnmetRequirement[] };
  if (project) {
    return { ...base, cost: project.cost, status: 'in_construction', buildSeconds: project.duration };
  }
  if (level >= def.maxLevel) {
    return { ...base, cost: null, status: 'max_level', buildSeconds: 0 };
  }
  const cost = upgradeCost(id, level);
  const seconds = buildSeconds(id, level);
  const unmet = unmetRequirements(state, id);
  if (unmet.length > 0) {
    return { ...base, cost, status: 'locked', buildSeconds: seconds, unmet };
  }
  if (def.kind === 'vehicle' && plannedVehicles(state) >= fleetOf(state.upgrades).slots) {
    return { ...base, cost, status: 'no_slot', buildSeconds: seconds };
  }
  if (def.kind !== 'upgrade' && state.construction.projects.length >= BALANCE.construction.maxProjects) {
    return { ...base, cost, status: 'queue_full', buildSeconds: seconds };
  }
  const missing = Math.max(0, cost - state.money);
  return {
    ...base,
    cost,
    status: missing > 0 ? 'insufficient_funds' : 'available',
    missingMoney: missing,
    buildSeconds: seconds,
  };
}

export type PurchaseResult =
  | { ok: true; state: GameState; cost: number; construction: boolean }
  | { ok: false; reason: Exclude<UpgradeStatus, 'available'> | 'unknown_upgrade' };

/**
 * Buy one level. Upgrades take effect immediately; facilities and vehicles
 * are paid now and become a construction project (construction.ts) that
 * raises the level when it is finished. Never mutates the input state; a
 * second order for the same facility is refused while one is running.
 */
export function purchaseUpgrade(state: GameState, id: UpgradeId): PurchaseResult {
  if (!(id in UPGRADES)) return { ok: false, reason: 'unknown_upgrade' };
  const info = getUpgradeInfo(state, id);
  if (info.status !== 'available' || info.cost === null) {
    return { ok: false, reason: info.status as Exclude<UpgradeStatus, 'available'> };
  }
  const next = cloneState(state);
  next.money -= info.cost;
  next.stats.upgradesBought += 1;
  next.tutorial.firstUpgradeDone = true;
  const seconds = buildSeconds(id, state.upgrades[id]);
  if (seconds > 0) {
    next.construction.projects.push({ id, toLevel: state.upgrades[id] + 1, cost: info.cost, duration: seconds, progress: 0 });
    return { ok: true, state: next, cost: info.cost, construction: true };
  }
  next.upgrades[id] += 1;
  return { ok: true, state: next, cost: info.cost, construction: false };
}

export interface UpgradePreview {
  before: Economy;
  after: Economy;
  steadyBefore: Economy;
  steadyAfter: Economy;
}

/** Economy before/after one more level – used to explain each upgrade. */
export function previewUpgrade(state: GameState, id: UpgradeId): UpgradePreview {
  const after = cloneState(state);
  after.upgrades[id] = Math.min(UPGRADES[id].maxLevel, after.upgrades[id] + 1);
  return {
    before: economyOf(state),
    after: economyOf(after),
    steadyBefore: steadyEconomyOf(state),
    steadyAfter: steadyEconomyOf(after),
  };
}

/**
 * Facilities with a build site whose requirements are met (for the world
 * view: plots are shown as available instead of locked). Pure.
 */
export function unlockedSites(state: GameState): Partial<Record<UpgradeId, boolean>> {
  const out: Partial<Record<UpgradeId, boolean>> = {};
  for (const id of UPGRADE_ORDER) {
    if (UPGRADES[id].kind !== 'facility') continue;
    out[id] = unmetRequirements(state, id).length === 0;
  }
  return out;
}

/**
 * State of a build site / facility as the build menu shows it (§5 of the
 * Phase 04 order). "Fertiggestellt" (just completed) is a session notice in
 * the UI and not part of the game state.
 *  - locked:    requirements not met (Gesperrt)
 *  - available: can be ordered now or once the money is there (Verfügbar)
 *  - planned:   ordered, waiting for a free construction crew (Geplant)
 *  - building:  a crew is working on it (Im Bau / Ausbau läuft)
 *  - operating: built and running, further levels possible (In Betrieb)
 *  - complete:  highest level reached (Vollständig ausgebaut)
 */
export type SiteStatus = 'locked' | 'available' | 'planned' | 'building' | 'operating' | 'complete';

export function siteStatus(state: GameState, id: UpgradeId): SiteStatus {
  const index = state.construction.projects.findIndex((p) => p.id === id);
  if (index >= 0) return activeProjects(state)[index] ? 'building' : 'planned';
  const level = state.upgrades[id];
  if (level >= UPGRADES[id].maxLevel) return 'complete';
  if (level > 0) return 'operating';
  return unmetRequirements(state, id).length > 0 ? 'locked' : 'available';
}
