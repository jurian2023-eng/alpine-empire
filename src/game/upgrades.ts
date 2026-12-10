import { BALANCE } from './config/balance';
import { UPGRADES } from './config/upgrades';
import { computeEconomy, computeSteadyEconomy } from './economy';
import { cloneState } from './state';
import type { Economy, GameState, UpgradeId } from './types';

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

export type UpgradeStatus = 'available' | 'insufficient_funds' | 'locked' | 'max_level';

export interface UpgradeInfo {
  id: UpgradeId;
  level: number;
  maxLevel: number;
  cost: number | null;
  status: UpgradeStatus;
  missingMoney: number;
}

export function isUnlocked(state: GameState, id: UpgradeId): boolean {
  const req = UPGRADES[id].requires;
  return !req || state.upgrades[req.id] >= req.level;
}

export function getUpgradeInfo(state: GameState, id: UpgradeId): UpgradeInfo {
  const def = UPGRADES[id];
  const level = state.upgrades[id];
  if (level >= def.maxLevel) {
    return { id, level, maxLevel: def.maxLevel, cost: null, status: 'max_level', missingMoney: 0 };
  }
  const cost = upgradeCost(id, level);
  if (!isUnlocked(state, id)) {
    return { id, level, maxLevel: def.maxLevel, cost, status: 'locked', missingMoney: 0 };
  }
  const missing = Math.max(0, cost - state.money);
  return {
    id,
    level,
    maxLevel: def.maxLevel,
    cost,
    status: missing > 0 ? 'insufficient_funds' : 'available',
    missingMoney: missing,
  };
}

export type PurchaseResult =
  | { ok: true; state: GameState; cost: number }
  | { ok: false; reason: Exclude<UpgradeStatus, 'available'> | 'unknown_upgrade' };

/** Buy one level of an upgrade. Never mutates the input state. */
export function purchaseUpgrade(state: GameState, id: UpgradeId): PurchaseResult {
  if (!(id in UPGRADES)) return { ok: false, reason: 'unknown_upgrade' };
  const info = getUpgradeInfo(state, id);
  if (info.status !== 'available' || info.cost === null) {
    return { ok: false, reason: info.status as Exclude<UpgradeStatus, 'available'> };
  }
  const next = cloneState(state);
  next.money -= info.cost;
  next.upgrades[id] += 1;
  next.stats.upgradesBought += 1;
  next.tutorial.firstUpgradeDone = true;
  return { ok: true, state: next, cost: info.cost };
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
    before: computeEconomy(state),
    after: computeEconomy(after),
    steadyBefore: computeSteadyEconomy(state),
    steadyAfter: computeSteadyEconomy(after),
  };
}
