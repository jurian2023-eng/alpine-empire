import { BALANCE } from './config/balance';
import { UPGRADES, UPGRADE_ORDER } from './config/upgrades';
import { clampPriceFactor, computeSteadyEconomy } from './economy';
import { cloneState } from './state';
import type { Bottleneck, Economy, GameState, UpgradeId, UpgradeLevels } from './types';
import { getUpgradeInfo, upgradeCost, type UpgradeInfo } from './upgrades';

/**
 * Investment analysis. Every number is derived from the same pure economy
 * that runs the simulation – forecasts use the long-term ("steady") economy:
 * reputation settled, snow at its long-term average.
 */

/** What an upgrade mainly changes – decides how a forecast is explained. */
export type UpgradeRole = 'lift' | 'parking' | 'demand' | 'quality' | 'price' | 'spend' | 'offer';

export const UPGRADE_ROLE: Record<UpgradeId, UpgradeRole> = {
  lift_capacity: 'lift',
  chairlift: 'offer',
  parking: 'parking',
  marketing: 'demand',
  blue_piste: 'offer',
  piste_grooming: 'quality',
  snowmaking: 'quality',
  ticket_office: 'price',
  kiosk: 'spend',
};

export type ForecastReason =
  /** More net income – pays back after paybackHours. */
  | 'pays_off'
  /** Capacity upgrade, but fewer guests want to come than can be transported. */
  | 'demand_limited'
  /** More demand, but the lifts cannot transport more guests. */
  | 'lift_limited'
  /** More demand, but car guests find no parking spot. */
  | 'parking_limited'
  /** Effect exists, but the extra operating costs are higher. */
  | 'costs_exceed'
  /** Already at the highest level. */
  | 'max_level';

export interface UpgradeForecast {
  id: UpgradeId;
  info: UpgradeInfo;
  cost: number | null;
  missingMoney: number;
  before: Economy;
  after: Economy;
  /** Changes per hour in the long-term economy. */
  deltaCapacity: number;
  deltaDemand: number;
  deltaVisitors: number;
  deltaRevenue: number;
  deltaCosts: number;
  deltaNet: number;
  /** Hours until the investment is earned back (null if it never is). */
  paybackHours: number | null;
  reason: ForecastReason;
  /** Bottleneck of the resort before the purchase. */
  bottleneck: Bottleneck;
  /** If the upgrade does not pay off on its own: an upgrade after which it does. */
  enabler: UpgradeId | null;
}

// ------------------------------------------------------------------ cache
// Steady economies depend only on levels and price (not on money, time or
// current reputation), so they are cached across renders and simulations.
const cache = new Map<string, Economy>();
const CACHE_LIMIT = 400;

function keyOf(upgrades: UpgradeLevels, factor: number): string {
  let key = clampPriceFactor(factor).toFixed(2);
  for (const id of UPGRADE_ORDER) key += ',' + upgrades[id];
  return key;
}

export function steadyFor(upgrades: UpgradeLevels, factor: number): Economy {
  const key = keyOf(upgrades, factor);
  const hit = cache.get(key);
  if (hit) return hit;
  const eco = computeSteadyEconomy({
    upgrades,
    pricing: { ticketFactor: factor },
    reputation: BALANCE.startReputation,
    snowDepth: 0,
    simTime: 0,
  });
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(key, eco);
  return eco;
}

const withLevel = (upgrades: UpgradeLevels, id: UpgradeId, delta = 1): UpgradeLevels => ({
  ...upgrades,
  [id]: Math.min(UPGRADES[id].maxLevel, upgrades[id] + delta),
});

/** Primary capacity number of an economy for "capacity gain" displays. */
function capacityOf(eco: Economy, id: UpgradeId): number {
  if (id === 'parking') return eco.parkingCapacity;
  if (id === 'blue_piste') return eco.pisteCapacity;
  return eco.liftCapacity;
}

function netGain(upgrades: UpgradeLevels, id: UpgradeId, factor: number): number {
  return steadyFor(withLevel(upgrades, id), factor).netPerHour - steadyFor(upgrades, factor).netPerHour;
}

/** An upgrade that makes `id` profitable once bought first (or null). */
export function findEnabler(state: GameState, id: UpgradeId): UpgradeId | null {
  const factor = state.pricing.ticketFactor;
  let best: UpgradeId | null = null;
  let bestGain = 0;
  for (const other of UPGRADE_ORDER) {
    if (other === id) continue;
    const def = UPGRADES[other];
    if (state.upgrades[other] >= def.maxLevel) continue;
    // Requirements of `other` must be met (or be `id` itself).
    const req = def.requires;
    if (req && state.upgrades[req.id] < req.level) continue;
    const withOther = withLevel(state.upgrades, other);
    const gain = netGain(withOther, id, factor);
    if (gain > bestGain + 1) {
      bestGain = gain;
      best = other;
    }
  }
  return best;
}

export function forecastUpgrade(state: GameState, id: UpgradeId): UpgradeForecast {
  const info = getUpgradeInfo(state, id);
  const factor = state.pricing.ticketFactor;
  const before = steadyFor(state.upgrades, factor);
  const after = steadyFor(withLevel(state.upgrades, id), factor);
  const deltaNet = after.netPerHour - before.netPerHour;
  const deltaVisitors = after.visitorsPerHour - before.visitorsPerHour;
  const deltaDemand = after.demand - before.demand;
  const cost = info.cost;

  let reason: ForecastReason;
  if (info.status === 'max_level') reason = 'max_level';
  else if (deltaNet > 0.5) reason = 'pays_off';
  else {
    const role = UPGRADE_ROLE[id];
    if ((role === 'lift' || role === 'parking') && before.bottleneck === 'demand') reason = 'demand_limited';
    else if (role === 'lift' && before.bottleneck === 'parking') reason = 'parking_limited';
    else if (role === 'parking' && before.bottleneck === 'lift') reason = 'lift_limited';
    else if (role === 'demand' && deltaVisitors < Math.max(1, deltaDemand * 0.5)) {
      reason = after.bottleneck === 'parking' ? 'parking_limited' : 'lift_limited';
    } else reason = 'costs_exceed';
  }

  const enabler = reason !== 'pays_off' && reason !== 'max_level' ? findEnabler(state, id) : null;

  return {
    id,
    info,
    cost,
    missingMoney: info.missingMoney,
    before,
    after,
    deltaCapacity: capacityOf(after, id) - capacityOf(before, id),
    deltaDemand,
    deltaVisitors,
    deltaRevenue: after.grossPerHour - before.grossPerHour,
    deltaCosts: after.costsPerHour - before.costsPerHour,
    deltaNet,
    paybackHours: cost !== null && deltaNet > 0.5 ? cost / deltaNet : null,
    reason,
    bottleneck: before.bottleneck,
    enabler,
  };
}

/**
 * The upgrade a sensible manager would buy next: the best long-term net gain
 * per franc (unlocking new facilities counts a little extra). Used by the
 * long-term simulations and as the "recommended" badge.
 */
export function recommendUpgrade(state: GameState, unlockBonus = 400): UpgradeId | null {
  let best: UpgradeId | null = null;
  let bestScore = -Infinity;
  const factor = state.pricing.ticketFactor;
  const base = steadyFor(state.upgrades, factor).netPerHour;
  for (const id of UPGRADE_ORDER) {
    const info = getUpgradeInfo(state, id);
    if (info.status === 'locked' || info.status === 'max_level' || info.cost === null) continue;
    const gain = steadyFor(withLevel(state.upgrades, id), factor).netPerHour - base + (state.upgrades[id] === 0 ? unlockBonus : 0);
    const score = gain / info.cost;
    if (gain > 0 && score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

// ---------------------------------------------------------- investments

export interface InvestmentLine {
  id: UpgradeId;
  level: number;
  invested: number;
}

export interface InvestmentOverview {
  lines: InvestmentLine[];
  total: number;
  /** Total possible with today's content. */
  totalPossible: number;
  levels: number;
  maxLevels: number;
}

/** Money spent on facilities so far, derived from the levels (prices are fixed). */
export function investedIn(id: UpgradeId, level: number): number {
  let sum = 0;
  for (let l = 0; l < level; l++) sum += upgradeCost(id, l);
  return sum;
}

export function investmentOverview(state: GameState): InvestmentOverview {
  const lines = UPGRADE_ORDER.map((id) => ({ id, level: state.upgrades[id], invested: investedIn(id, state.upgrades[id]) }));
  return {
    lines,
    total: lines.reduce((s, l) => s + l.invested, 0),
    totalPossible: UPGRADE_ORDER.reduce((s, id) => s + investedIn(id, UPGRADES[id].maxLevel), 0),
    levels: lines.reduce((s, l) => s + l.level, 0),
    maxLevels: UPGRADE_ORDER.reduce((s, id) => s + UPGRADES[id].maxLevel, 0),
  };
}

// --------------------------------------------------------------- pricing

export interface PriceForecast {
  factor: number;
  before: Economy;
  after: Economy;
  deltaVisitors: number;
  deltaNet: number;
  deltaSatisfaction: number;
}

/** Long-term effect of a different ticket price factor. */
export function forecastPrice(state: GameState, factor: number): PriceForecast {
  const f = clampPriceFactor(factor);
  const before = steadyFor(state.upgrades, state.pricing.ticketFactor);
  const after = steadyFor(state.upgrades, f);
  return {
    factor: f,
    before,
    after,
    deltaVisitors: after.visitorsPerHour - before.visitorsPerHour,
    deltaNet: after.netPerHour - before.netPerHour,
    deltaSatisfaction: after.satisfaction - before.satisfaction,
  };
}

/** Best price factor for the long-term net income (grid search over the allowed range). */
export function bestPriceFactor(state: GameState): number {
  const p = BALANCE.pricing;
  let best: number = p.defaultFactor;
  let bestNet = -Infinity;
  for (let f = p.minFactor; f <= p.maxFactor + 1e-9; f += p.step) {
    const net = steadyFor(state.upgrades, f).netPerHour;
    if (net > bestNet + 1e-6) {
      bestNet = net;
      best = clampPriceFactor(f);
    }
  }
  return best;
}

/** Sets the price factor (pure). */
export function withPriceFactor(state: GameState, factor: number): GameState {
  const next = cloneState(state);
  next.pricing.ticketFactor = clampPriceFactor(factor);
  return next;
}
