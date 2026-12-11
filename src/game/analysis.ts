import { BALANCE } from './config/balance';
import { AUTOPILOT } from './config/staff';
import { UPGRADES, UPGRADE_ORDER } from './config/upgrades';
import { clampPriceFactor, computeQuickAnnualEconomy, computeSteadyEconomy, NO_MODIFIERS } from './economy';
import { cloneManagement, forecastModifiers, probeModifiers } from './management';
import { plannedLevels } from './construction';
import { cloneState } from './state';
import type { Bottleneck, Economy, EconomyModifiers, GameState, UpgradeId, UpgradeLevels } from './types';
import { getUpgradeInfo, isUnlocked, upgradeCost, type UpgradeInfo } from './upgrades';

/**
 * Investment analysis. Every number is derived from the same pure economy
 * that runs the simulation – forecasts use the long-term ("steady") economy:
 * reputation settled, snow at its long-term average.
 */

/** What an upgrade mainly changes – decides how a forecast is explained. */
export type UpgradeRole = 'lift' | 'parking' | 'demand' | 'quality' | 'price' | 'spend' | 'offer' | 'cost';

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
  larch_lift: 'offer',
  larch_piste: 'offer',
  express_lift: 'offer',
  red_piste: 'offer',
  gondola: 'offer',
  black_piste: 'offer',
  restaurant: 'spend',
  mountain_hut: 'spend',
  panorama_restaurant: 'spend',
  guesthouse: 'spend',
  hotel: 'spend',
  rental: 'spend',
  ski_school: 'spend',
  souvenir_shop: 'spend',
  workshop: 'cost',
  vehicle_hall: 'quality',
  parking_garage: 'parking',
  groomer_compact: 'quality',
  groomer_winch: 'quality',
  snowmobile: 'quality',
  service_vehicle: 'cost',
  hiking_trails: 'offer',
  bike_trails: 'offer',
  bike_rental: 'spend',
  viewing_platform: 'offer',
  summer_toboggan: 'offer',
  weather_station: 'quality',
  water_reservoir: 'quality',
  snowmaking_hp: 'quality',
  wind_protection: 'lift',
  avalanche_protection: 'quality',
  rescue_station: 'quality',
};

/** Upgrades that change capacity or demand – candidates that can make another one pay off. */
const ENABLER_ROLES: UpgradeRole[] = ['lift', 'parking', 'demand', 'offer'];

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
  | 'max_level'
  /** A lift that transports guests only once its piste (the enabler) exists. */
  | 'needs_partner';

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
const CACHE_LIMIT = 2000;

function keyOf(upgrades: UpgradeLevels, factor: number, mods: EconomyModifiers): string {
  let key = clampPriceFactor(factor).toFixed(2);
  for (const id of UPGRADE_ORDER) key += ',' + upgrades[id];
  if (mods !== NO_MODIFIERS) {
    key += '|';
    for (const v of Object.values(mods)) key += v + ',';
  }
  return key;
}

/**
 * Long-term economy for levels, price and the management's static effects
 * (staff, managers, training, maintenance plan – see management.ts →
 * forecastModifiers). Without modifiers it is the Phase 04 forecast.
 */
export function steadyFor(upgrades: UpgradeLevels, factor: number, mods: EconomyModifiers = NO_MODIFIERS): Economy {
  const key = keyOf(upgrades, factor, mods);
  const hit = cache.get(key);
  if (hit) return hit;
  const eco = computeSteadyEconomy(
    {
      upgrades,
      pricing: { ticketFactor: factor },
      reputation: BALANCE.startReputation,
      snowDepth: 0,
      simTime: 0,
    },
    mods,
  );
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  cache.set(key, eco);
  return eco;
}

/**
 * Quick estimate at a fixed reputation (one economy evaluation instead of the
 * steady-state iteration). Only for ranking many alternatives against each
 * other; decisions themselves are always checked with steadyFor.
 */
export function estimateAt(upgrades: UpgradeLevels, factor: number, reputation: number, mods: EconomyModifiers = NO_MODIFIERS): Economy {
  // Annual mean (winter and summer) so summer and safety investments rank fairly.
  return computeQuickAnnualEconomy({ upgrades, pricing: { ticketFactor: factor }, reputation, snowDepth: 0, simTime: 0 }, mods);
}

const withLevel = (upgrades: UpgradeLevels, id: UpgradeId, delta = 1): UpgradeLevels => ({
  ...upgrades,
  [id]: Math.min(UPGRADES[id].maxLevel, upgrades[id] + delta),
});

/** Primary capacity number of an economy for "capacity gain" displays. */
function capacityOf(eco: Economy, id: UpgradeId): number {
  if (id === 'parking') return eco.parkingCapacity;
  if (UPGRADES[id].group === 'piste') return eco.pisteCapacity;
  const building = eco.buildings.find((b) => b.id === id);
  if (building) return building.capacity;
  return eco.liftCapacity;
}

/**
 * Levels a forecast starts from: built levels plus running projects – the
 * player sees the effect of a purchase on top of what is already ordered.
 */
export function baseLevels(state: GameState): UpgradeLevels {
  return plannedLevels(state);
}

/** A partner (lift → piste) that has to follow before this one earns anything. */
export function missingPartner(levels: UpgradeLevels, id: UpgradeId): UpgradeId | null {
  const partner = UPGRADES[id].partner;
  return partner && levels[partner] === 0 ? partner : null;
}

function netGain(upgrades: UpgradeLevels, id: UpgradeId, factor: number, mods: EconomyModifiers): number {
  return steadyFor(withLevel(upgrades, id), factor, mods).netPerHour - steadyFor(upgrades, factor, mods).netPerHour;
}

/** An upgrade that makes `id` profitable once bought first (or null). */
export function findEnabler(state: GameState, id: UpgradeId): UpgradeId | null {
  const factor = state.pricing.ticketFactor;
  const mods = forecastModifiers(state);
  const levels = baseLevels(state);
  const partner = missingPartner(levels, id);
  if (partner) return partner;
  let best: UpgradeId | null = null;
  let bestGain = 0;
  for (const other of UPGRADE_ORDER) {
    if (other === id || !ENABLER_ROLES.includes(UPGRADE_ROLE[other])) continue;
    const def = UPGRADES[other];
    if (levels[other] >= def.maxLevel) continue;
    if (!isUnlocked(state, other)) continue;
    const withOther = withLevel(levels, other);
    const gain = netGain(withOther, id, factor, mods);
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
  const mods = forecastModifiers(state);
  const levels = baseLevels(state);
  const before = steadyFor(levels, factor, mods);
  const after = steadyFor(withLevel(levels, id), factor, mods);
  const deltaNet = after.netPerHour - before.netPerHour;
  const deltaVisitors = after.visitorsPerHour - before.visitorsPerHour;
  const deltaDemand = after.demand - before.demand;
  const cost = info.cost;

  let reason: ForecastReason;
  if (info.status === 'max_level') reason = 'max_level';
  else if (deltaNet > 0.5) reason = 'pays_off';
  else if (missingPartner(levels, id)) reason = 'needs_partner';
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
  const mods = forecastModifiers(state);
  const levels = baseLevels(state);
  const base = steadyFor(levels, factor, mods).netPerHour;
  for (const id of UPGRADE_ORDER) {
    const info = getUpgradeInfo(state, id);
    if (info.status === 'locked' || info.status === 'max_level' || info.status === 'in_construction') continue;
    if (info.status === 'no_slot' || info.status === 'queue_full' || info.cost === null) continue;
    // A lift without its piste earns nothing: judge lift + piste together.
    const partner = missingPartner(levels, id);
    const target = partner ? withLevel(withLevel(levels, id), partner) : withLevel(levels, id);
    const cost = info.cost + (partner ? upgradeCost(partner, 0) : 0);
    const gain = steadyFor(target, factor, mods).netPerHour - base + (levels[id] === 0 ? unlockBonus : 0);
    const score = gain / cost;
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
  // Ordered projects are paid already: they count as invested.
  const levels = baseLevels(state);
  const lines = UPGRADE_ORDER.map((id) => ({ id, level: levels[id], invested: investedIn(id, levels[id]) }));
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
  const mods = forecastModifiers(state);
  const before = steadyFor(state.upgrades, state.pricing.ticketFactor, mods);
  const after = steadyFor(state.upgrades, f, mods);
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
  const mods = forecastModifiers(state);
  for (let f = p.minFactor; f <= p.maxFactor + 1e-9; f += p.step) {
    const net = steadyFor(state.upgrades, f, mods).netPerHour;
    if (net > bestNet + 1e-6) {
      bestNet = net;
      best = clampPriceFactor(f);
    }
  }
  return best;
}

/**
 * Sets the price factor (pure). A manual change has priority: the autopilot
 * leaves the price alone for AUTOPILOT.manualHoldHours afterwards.
 */
export function withPriceFactor(state: GameState, factor: number, manual = true): GameState {
  const next = cloneState(state);
  next.pricing.ticketFactor = clampPriceFactor(factor);
  if (manual) next.management.priceHoldUntil = state.simTime + AUTOPILOT.manualHoldHours * 3600;
  return next;
}

export interface ManagementForecast {
  /** Change of the long-term net income per hour (salaries included). */
  netPerHour: number;
  visitorsPerHour: number;
  satisfaction: number;
}

/**
 * Long-term effect of a management change (hire, manager, training, plan) –
 * the same forecast the autopilot uses. `change` mutates a copy.
 */
export function forecastManagement(state: Pick<GameState, 'upgrades' | 'management' | 'pricing' | 'construction'>, change: (m: GameState['management']) => void): ManagementForecast {
  const levels = plannedLevels(state);
  const factor = state.pricing.ticketFactor;
  const before = steadyFor(levels, factor, forecastModifiers(state));
  const m = cloneManagement(state.management);
  change(m);
  const after = steadyFor(levels, factor, probeModifiers(state.upgrades, m));
  return {
    netPerHour: after.netPerHour - before.netPerHour,
    visitorsPerHour: after.visitorsPerHour - before.visitorsPerHour,
    satisfaction: after.satisfaction - before.satisfaction,
  };
}
