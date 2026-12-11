import { BALANCE } from './config/balance';
import {
  AUTOPILOT,
  AUTOPILOT_PERMISSION_IDS,
  AUTOPILOT_STRATEGY_IDS,
  DEPARTMENTS,
  MAINTENANCE,
  MAINTENANCE_PLAN_IDS,
  MANAGER_IDS,
  MAX_EXTRA_STAFF,
  PROGRAM_IDS,
  PROGRAM_TUNING,
  PROGRAMS,
  STAFF_GROUP_IDS,
  STAFF_GROUPS,
  UPGRADE_DEPARTMENT,
  type AutopilotPermissionId,
  type AutopilotStrategyId,
  type MaintenancePlanId,
  type ManagerId,
  type ProgramId,
  type StaffGroupId,
} from './config/staff';
import { UPGRADE_ORDER, UPGRADES } from './config/upgrades';
import { estimateAt, missingPartner, steadyFor } from './analysis';
import { plannedLevels } from './construction';
import { clampPriceFactor } from './economy';
import {
  cloneManagement,
  departmentManager,
  economyOf,
  forecastModifiers,
  probeModifiers,
  halfStaff,
  hireCost,
  hireStaff,
  reliabilityFactor,
  startTraining,
  trainingOffer,
} from './management';
import { getUpgradeInfo, purchaseUpgrade, upgradeCost } from './upgrades';
import { DAY_SECONDS, EVENT_IDS, EVENTS, SKI_INTEREST, SUMMER_INTEREST, type EventId } from './config/world';
import { calendarOfDay, dayIndex, eventAvailable, interestAt, planEvent } from './world';
import type { AutopilotSettings, Economy, EconomyModifiers, GameState, ManagementLogEntry, ManagementReason, ManagementReport, TrainingProject, UpgradeId, UpgradeLevels } from './types';

/**
 * Alpine Autopilot – a rule-based general manager (no external services).
 *
 *  - Runs only with a hired Geschäftsführer, only when the player switched it
 *    on, and offline only when the player allowed that separately.
 *  - Acts only through permissions the player granted, and only in
 *    departments that have a manager.
 *  - Never spends the safety reserve, at most `maxShare` of the money above
 *    it per investment, at most `dailyLimit` per simulated day.
 *  - Decides at fixed simulated times (every 30/20/15 min by CEO level,
 *    prices and maintenance every 6 h), one investment per decision. The
 *    simulation stops exactly at these times, so money earned later is never
 *    spent earlier, and the result is the same online, offline and on reload.
 *  - Uses the same forecasts as the player (analysis.ts → steadyFor) and
 *    buys nothing if nothing pays off under the chosen strategy.
 */

export type AutopilotMode = 'online' | 'offline';

export function autopilotActive(state: GameState, mode: AutopilotMode): boolean {
  const m = state.management;
  if (!m.autopilot.enabled || m.managers.ceo <= 0) return false;
  return mode === 'online' || m.autopilot.offline;
}

export function decisionInterval(state: GameState): number {
  const level = Math.max(1, Math.min(3, state.management.managers.ceo));
  return AUTOPILOT.intervalMinutes[level - 1] * 60;
}

/** Seconds until the autopilot decides next (Infinity if it does not run). */
export function nextDecisionIn(state: GameState, mode: AutopilotMode): number {
  if (!autopilotActive(state, mode)) return Infinity;
  const m = state.management;
  return Math.max(0, Math.min(m.nextDecisionAt, m.nextOperationsAt) - state.simTime);
}

// ------------------------------------------------------------ settings

function pick<T extends number>(options: readonly T[], value: unknown, fallback: T): T {
  return typeof value === 'number' && (options as readonly number[]).includes(value) ? (value as T) : fallback;
}

/** Validated settings (unknown input → safe defaults, investments off). */
export function normalizeAutopilot(raw: unknown, base: AutopilotSettings): AutopilotSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const permsRaw = r.permissions && typeof r.permissions === 'object' ? (r.permissions as Record<string, unknown>) : {};
  const permissions = { ...base.permissions };
  for (const id of AUTOPILOT_PERMISSION_IDS) permissions[id] = permsRaw[id] === true;
  const d = AUTOPILOT.defaults;
  return {
    enabled: r.enabled === true,
    offline: r.offline === true,
    strategy: AUTOPILOT_STRATEGY_IDS.includes(r.strategy as AutopilotStrategyId) ? (r.strategy as AutopilotStrategyId) : base.strategy,
    permissions,
    reserveHours: pick(AUTOPILOT.reserveHoursOptions, r.reserveHours, d.reserveHours),
    minBalance: pick(AUTOPILOT.minBalanceOptions, r.minBalance, d.minBalance),
    maxShare: pick(AUTOPILOT.maxShareOptions, r.maxShare, d.maxShare),
    maxInvestment: pick(AUTOPILOT.maxInvestmentOptions, r.maxInvestment, d.maxInvestment),
    dailyLimit: pick(AUTOPILOT.dailyLimitOptions, r.dailyLimit, d.dailyLimit),
  };
}

/** Changes settings (pure). Switching the autopilot on schedules the first decision now. */
export function withAutopilotSettings(state: GameState, patch: Partial<AutopilotSettings>): GameState {
  const m = cloneManagement(state.management);
  const merged = normalizeAutopilot({ ...m.autopilot, ...patch, permissions: { ...m.autopilot.permissions, ...(patch.permissions ?? {}) } }, m.autopilot);
  if (merged.enabled && !m.autopilot.enabled) {
    m.nextDecisionAt = state.simTime;
    m.nextOperationsAt = state.simTime;
  }
  m.autopilot = merged;
  return { ...state, management: m };
}

// -------------------------------------------------------------- budget

export interface AutopilotBudget {
  /** Safety reserve the autopilot never touches. */
  reserve: number;
  /** Money above the reserve. */
  available: number;
  /** Largest single investment allowed right now. */
  perInvestment: number;
  /** Left of today's limit. */
  dayLeft: number;
  /** min(perInvestment, dayLeft) – what the next decision may spend. */
  budget: number;
  /** Operating costs per hour the reserve is based on (incl. ordered facilities). */
  costsPerHour: number;
}

function dayOf(simTime: number): number {
  return Math.floor(simTime / BALANCE.history.daySeconds);
}

export function autopilotBudget(state: GameState): AutopilotBudget {
  const m = state.management;
  const ap = m.autopilot;
  // Running costs of everything ordered (facilities under construction will cost too).
  const costsPerHour = steadyFor(plannedLevels(state), state.pricing.ticketFactor, forecastModifiers(state)).costsPerHour;
  let reserve = Math.max(ap.minBalance, ap.reserveHours * costsPerHour);
  // Phase 06: the finance manager keeps more back before a quiet season.
  if (m.managers.finance_manager > 0 && quietSeasonAhead(state)) reserve = Math.max(ap.minBalance, ap.reserveHours * costsPerHour * AUTOPILOT.quietReserve);
  const available = Math.max(0, state.money - reserve);
  let perInvestment = available * ap.maxShare;
  if (ap.maxInvestment > 0) perInvestment = Math.min(perInvestment, ap.maxInvestment);
  const spent = m.budgetDay === dayOf(state.simTime) ? m.spentToday : 0;
  const dayLeft = Math.max(0, ap.dailyLimit - spent);
  return { reserve, available, perInvestment, dayLeft, budget: Math.min(perInvestment, dayLeft), costsPerHour };
}

// ---------------------------------------------------------- candidates

/** Which permission covers buying the next level of an upgrade. */
export function permissionFor(levels: UpgradeLevels, id: UpgradeId): AutopilotPermissionId {
  const def = UPGRADES[id];
  // Phase 06: summer offers and safety facilities need their own permission –
  // also for further levels, so no existing permission is silently widened.
  if (def.group === 'summer') return 'summer_offers';
  if (def.group === 'safety') return 'safety';
  if (def.kind === 'vehicle') return 'vehicles';
  if (def.kind === 'upgrade' || levels[id] > 0) return 'upgrade_existing';
  if (def.group === 'lift') return 'lifts';
  if (def.group === 'piste') return 'pistes';
  return 'buildings';
}

/** Is a manager in charge? New facilities also need the Bauleiter. */
export function upgradeManaged(state: GameState, id: UpgradeId): boolean {
  const m = state.management;
  if (!departmentManager(m, UPGRADE_DEPARTMENT[id])) return false;
  if (UPGRADES[id].kind === 'facility' && state.upgrades[id] === 0) return m.managers.construction_lead > 0;
  return true;
}

type Candidate =
  | { kind: 'upgrade'; id: UpgradeId; cost: number; partner: UpgradeId | null }
  | { kind: 'hire'; id: StaffGroupId; count: number; cost: number }
  | { kind: 'training'; training: TrainingProject['kind']; id: ProgramId | ManagerId; toLevel: number; cost: number };

function candidates(state: GameState, budget: number): Candidate[] {
  const m = state.management;
  const perms = m.autopilot.permissions;
  const levels = plannedLevels(state);
  const out: Candidate[] = [];

  for (const id of UPGRADE_ORDER) {
    if (!perms[permissionFor(levels, id)] || !upgradeManaged(state, id)) continue;
    const info = getUpgradeInfo(state, id);
    if (info.status !== 'available' || info.cost === null || info.cost > budget) continue;
    // A lift earns nothing without its piste: only if the piste may follow.
    const partner = missingPartner(levels, id);
    if (partner && (!perms[permissionFor(levels, partner)] || !upgradeManaged(state, partner))) continue;
    out.push({ kind: 'upgrade', id, cost: info.cost, partner });
  }

  if (perms.hire_staff) {
    for (const id of STAFF_GROUP_IDS) {
      const def = STAFF_GROUPS[id];
      if (!def.available(state.upgrades) || !departmentManager(m, def.department)) continue;
      const count = Math.min(MAX_EXTRA_STAFF - m.staff[id], Math.max(1, Math.round(halfStaff(state.upgrades, id) / 3)));
      if (count <= 0) continue;
      const cost = hireCost(m, id, count);
      if (cost <= budget) out.push({ kind: 'hire', id, count, cost });
    }
  }

  if (perms.train_staff && m.training.length < PROGRAM_TUNING.slots) {
    for (const id of PROGRAM_IDS) {
      if (!departmentManager(m, PROGRAMS[id].department)) continue;
      const offer = trainingOffer(state, 'program', id);
      if (typeof offer !== 'string' && offer.cost <= budget) out.push({ kind: 'training', training: 'program', id, toLevel: offer.toLevel, cost: offer.cost });
    }
    for (const id of MANAGER_IDS) {
      const offer = trainingOffer(state, 'seminar', id);
      if (typeof offer !== 'string' && offer.cost <= budget) out.push({ kind: 'training', training: 'seminar', id, toLevel: offer.toLevel, cost: offer.cost });
    }
  }
  return out;
}

/** Levels and modifiers after the candidate. */
function afterOf(state: GameState, c: Candidate, levels: UpgradeLevels, mods: EconomyModifiers): { levels: UpgradeLevels; mods: EconomyModifiers } {
  if (c.kind === 'upgrade') {
    const after = { ...levels, [c.id]: Math.min(UPGRADES[c.id].maxLevel, levels[c.id] + 1) };
    if (c.partner) after[c.partner] = Math.max(after[c.partner], 1);
    return { levels: after, mods };
  }
  const m = cloneManagement(state.management);
  if (c.kind === 'hire') m.staff[c.id] += c.count;
  else if (c.training === 'program') m.programs[c.id as ProgramId] = c.toLevel;
  else m.managers[c.id as ManagerId] = c.toLevel;
  return { levels, mods: probeModifiers(state.upgrades, m) };
}

/** Total price of a candidate (a lift with its piste counts both). */
function totalCost(c: Candidate): number {
  return c.cost + (c.kind === 'upgrade' && c.partner ? upgradeCost(c.partner, 0) : 0);
}

/** Strategy value per hour of a change (CHF-equivalent, before acceptance rules). */
function effectiveGain(strategy: AutopilotStrategyId, before: Economy, after: Economy, c: Candidate, levels: UpgradeLevels): number {
  const s = AUTOPILOT.strategies[strategy];
  const isNew = c.kind === 'upgrade' && levels[c.id] === 0;
  const satValue = Math.max(0, before.grossPerHour) * s.satisfactionWeight;
  return (
    after.netPerHour - before.netPerHour +
    s.visitorWeight * (after.visitorsPerHour - before.visitorsPerHour) +
    satValue * (after.satisfaction - before.satisfaction) +
    (isNew ? s.unlockBonus : 0) +
    (strategy === 'full_build' && c.kind === 'upgrade' ? AUTOPILOT.fullBuildLevelValue : 0)
  );
}

interface Scored {
  candidate: Candidate;
  score: number;
  reason: ManagementReason;
  value: number;
}

/** Levels still missing to the full build (all upgrades at their maximum). */
export function openLevels(levels: UpgradeLevels): number {
  let n = 0;
  for (const id of UPGRADE_ORDER) n += UPGRADES[id].maxLevel - levels[id];
  return n;
}

/** How much longer a payback may be because the money would otherwise lie idle (1 … maxStretch). */
export function idleStretch(available: number, cost: number): number {
  const { ratio, maxStretch } = AUTOPILOT.idleCapital;
  if (!(cost > 0) || !(available > 0)) return 1;
  return Math.min(maxStretch, Math.max(1, available / (ratio * cost)));
}

function judge(strategy: AutopilotStrategyId, before: Economy, after: Economy, c: Candidate, levels: UpgradeLevels, available: number): Scored | null {
  const s = AUTOPILOT.strategies[strategy];
  const dNet = after.netPerHour - before.netPerHour;
  const dVis = after.visitorsPerHour - before.visitorsPerHour;
  const dSat = after.satisfaction - before.satisfaction;
  const cost = totalCost(c);
  const effective = effectiveGain(strategy, before, after, c, levels);
  const maxPayback = s.maxPaybackHours * idleStretch(available, cost);
  if (!(effective > 0.5) || !(cost > 0)) return null;
  if (strategy === 'full_build' && c.kind === 'upgrade') {
    // Every allowed level is built, cheapest first (the level value dominates
    // the score). Never into an annual loss: the resort must stay profitable.
    if (after.netPerHour <= 0 && dNet < 0) return null;
    return { candidate: c, score: effective / cost, reason: 'full_build', value: openLevels(levels) };
  }
  if (cost / effective > maxPayback) return null;
  if (strategy === 'satisfaction') {
    // Guest experience weighs heavily (in `effective`); a single step may
    // cost little satisfaction and the resort never loses money. A strict
    // "never any less" rule got stuck: every new lift first brings crowds,
    // so the resort stopped growing – and ended with less happy guests.
    if (dSat < -AUTOPILOT.satisfactionMaxDrop || after.netPerHour <= 0) return null;
    return dSat > AUTOPILOT.satisfactionTolerance
      ? { candidate: c, score: effective / cost, reason: 'satisfaction', value: dSat }
      : { candidate: c, score: effective / cost, reason: 'payback', value: dNet > 0.5 ? cost / dNet : cost / effective };
  }
  if (strategy === 'growth') {
    if (dNet < -0.01 * Math.abs(before.netPerHour)) return null;
    return dNet > 0.5 ? { candidate: c, score: effective / cost, reason: 'payback', value: cost / dNet } : { candidate: c, score: effective / cost, reason: 'growth', value: dVis };
  }
  // profit and balanced: the investment has to earn its money back by itself.
  if (!(dNet > 0.5) || cost / dNet > maxPayback) return null;
  return { candidate: c, score: effective / cost, reason: 'payback', value: cost / dNet };
}

// ------------------------------------------------------------- execute

function record(state: GameState, report: ManagementReport | null, entry: ManagementLogEntry): void {
  const m = state.management;
  m.log.push(entry);
  if (m.log.length > AUTOPILOT.logSize) m.log.splice(0, m.log.length - AUTOPILOT.logSize);
  if (!report) return;
  report.actionCount += 1;
  report.actions.push(entry);
  if (report.actions.length > AUTOPILOT.reportActions) report.actions.shift();
}

function spend(state: GameState, report: ManagementReport | null, cost: number): void {
  const m = state.management;
  const day = dayOf(state.simTime);
  if (m.budgetDay !== day) {
    m.budgetDay = day;
    m.spentToday = 0;
  }
  m.spentToday += cost;
  if (report) report.invested += cost;
}

/** Copies a result state of a pure action into the mutable simulation state. */
function adopt(state: GameState, next: GameState): void {
  Object.assign(state, next);
}

// The forecasts of a decision depend only on the planned and built levels,
// the management's lasting structure, the price and the strategy, never on
// money or time (the money only enters the cheap acceptance rule). Decisions every few minutes that find the resort unchanged
// (nothing affordable, nothing worth it) reuse them: the same numbers, no
// second computation. One entry; any change of the key starts a new memo.
interface MemoEntry {
  quick: number;
  after: { levels: UpgradeLevels; mods: EconomyModifiers };
  /** Full long-term forecast after the candidate (computed on demand). */
  full?: Economy;
}
interface DecisionMemo {
  key: string;
  before: Economy;
  quickBefore: Economy;
  entries: Map<string, MemoEntry>;
}
let memoCache: DecisionMemo | null = null;

function memoKey(state: GameState, levels: UpgradeLevels, strategy: AutopilotStrategyId): string {
  const m = state.management;
  let key = strategy + '|' + state.pricing.ticketFactor + '|' + m.maintenance.plan + '|';
  for (const id of UPGRADE_ORDER) key += levels[id] + ',' + state.upgrades[id] + ',';
  for (const id of STAFF_GROUP_IDS) key += m.staff[id] + ',';
  for (const id of MANAGER_IDS) key += m.managers[id] + ',';
  for (const id of PROGRAM_IDS) key += m.programs[id] + ',';
  return key;
}

function decisionMemo(state: GameState, levels: UpgradeLevels, strategy: AutopilotStrategyId): DecisionMemo {
  const key = memoKey(state, levels, strategy);
  if (memoCache && memoCache.key === key) return memoCache;
  const mods = forecastModifiers(state);
  const factor = state.pricing.ticketFactor;
  const before = steadyFor(levels, factor, mods);
  memoCache = { key, before, quickBefore: estimateAt(levels, factor, before.reputationTarget, mods), entries: new Map() };
  return memoCache;
}

function candidateKey(c: Candidate): string {
  switch (c.kind) {
    case 'upgrade':
      return 'u' + c.id + '|' + (c.partner ?? '') + '|' + c.cost;
    case 'hire':
      return 'h' + c.id + '|' + c.count + '|' + c.cost;
    case 'training':
      return 't' + c.training + c.id + '|' + c.toLevel + '|' + c.cost;
  }
}

function memoEntry(memo: DecisionMemo, state: GameState, c: Candidate, levels: UpgradeLevels, factor: number, strategy: AutopilotStrategyId): MemoEntry {
  const key = candidateKey(c);
  let entry = memo.entries.get(key);
  if (!entry) {
    const after = afterOf(state, c, levels, forecastModifiers(state));
    const gain = effectiveGain(strategy, memo.quickBefore, estimateAt(after.levels, factor, memo.before.reputationTarget, after.mods), c, levels);
    entry = { quick: gain / totalCost(c), after };
    memo.entries.set(key, entry);
  }
  return entry;
}

function judged(memo: DecisionMemo, entry: MemoEntry, c: Candidate, levels: UpgradeLevels, factor: number, strategy: AutopilotStrategyId, available: number): Scored | null {
  entry.full ??= steadyFor(entry.after.levels, factor, entry.after.mods);
  return judge(strategy, memo.before, entry.full, c, levels, available);
}

/** One investment decision (mutable). Returns the log entry or null. */
export function decideInvestment(state: GameState, report: ManagementReport | null, offline: boolean): ManagementLogEntry | null {
  const b = autopilotBudget(state);
  if (!(b.budget > 0)) return null;
  const list = candidates(state, b.budget);
  if (list.length === 0) return null;

  const strategy = state.management.autopilot.strategy;
  const levels = plannedLevels(state);
  const factor = state.pricing.ticketFactor;
  const memo = decisionMemo(state, levels, strategy);
  // Stage 1: rank every candidate with a quick estimate at the long-term
  // reputation. Stage 2: check the most promising ones with the full forecast.
  const ranked = list
    .map((c, i) => {
      const entry = memoEntry(memo, state, c, levels, factor, strategy);
      return { c, i, entry, score: entry.quick };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i);
  let best: Scored | null = null;
  for (const r of ranked.slice(0, AUTOPILOT.fullChecks)) {
    const scored = judged(memo, r.entry, r.c, levels, factor, strategy, b.available);
    if (scored && (!best || scored.score > best.score + 1e-12)) best = scored;
  }
  if (!best) return null;

  const c = best.candidate;
  let result;
  let amount: number;
  if (c.kind === 'upgrade') {
    result = purchaseUpgrade(state, c.id);
    amount = state.upgrades[c.id] + 1;
  } else if (c.kind === 'hire') {
    result = hireStaff(state, c.id, c.count);
    amount = c.count;
  } else {
    result = startTraining(state, c.training, c.id);
    amount = c.toLevel;
  }
  if (!result.ok) return null;
  adopt(state, result.state);
  spend(state, report, result.cost);
  if (report && c.kind === 'hire') report.hired += c.count;
  const entry: ManagementLogEntry = {
    t: state.simTime,
    action: c.kind,
    target: c.id,
    amount,
    cost: result.cost,
    reason: best.reason,
    value: best.value,
    strategy,
    offline,
  };
  record(state, report, entry);
  return entry;
}

/** Price factor the strategy aims for (long-term forecast over the allowed range). */
export function targetPriceFactor(state: GameState, strategy: AutopilotStrategyId): number {
  const p = BALANCE.pricing;
  const mods = forecastModifiers(state);
  const options: { f: number; eco: Economy }[] = [];
  for (let f = p.minFactor; f <= p.maxFactor + 1e-9; f += p.step) options.push({ f: clampPriceFactor(f), eco: steadyFor(state.upgrades, f, mods) });
  const bestNet = Math.max(...options.map((o) => o.eco.netPerHour));
  const value = (eco: Economy): number => {
    switch (strategy) {
      case 'profit':
        return eco.netPerHour;
      case 'growth':
        // Most guests while keeping 90 % of the best profit.
        return eco.netPerHour >= 0.9 * bestNet ? eco.visitorsPerHour : -Infinity;
      case 'satisfaction':
        return eco.netPerHour >= AUTOPILOT.satisfactionPriceShare * bestNet ? eco.satisfaction : -Infinity;
      case 'balanced':
      case 'full_build':
        return eco.netPerHour >= 0.95 * bestNet ? eco.netPerHour + 0.3 * eco.grossPerHour * eco.satisfaction : -Infinity;
    }
  };
  let best = options[0];
  for (const o of options) if (value(o.eco) > value(best.eco) + 1e-9) best = o;
  return best.f;
}

function priceReason(strategy: AutopilotStrategyId): ManagementReason {
  if (strategy === 'growth') return 'price_growth';
  if (strategy === 'satisfaction') return 'price_satisfaction';
  return 'price_profit';
}

/** Maintenance plan with the best long-term value for the strategy. */
export function targetPlan(state: GameState, strategy: AutopilotStrategyId): { plan: MaintenancePlanId; gain: number } {
  const current = state.management.maintenance.plan;
  const levels = state.upgrades;
  const factor = state.pricing.ticketFactor;
  const s = AUTOPILOT.strategies[strategy];
  let best = { plan: current, value: -Infinity, net: 0 };
  let currentNet = -Infinity;
  for (const plan of MAINTENANCE_PLAN_IDS) {
    // Saving on maintenance is never a guest-experience strategy.
    if (strategy === 'satisfaction' && plan === 'basic') continue;
    const m = cloneManagement(state.management);
    m.maintenance.plan = plan;
    const mods = probeModifiers(levels, m);
    // Long-term condition of the plan → lift availability.
    const reliability = reliabilityFactor(MAINTENANCE.plans[plan].target);
    const eco = steadyFor(levels, factor, { ...mods, liftCapacity: mods.liftCapacity * reliability });
    const value = eco.netPerHour + s.visitorWeight * eco.visitorsPerHour + Math.max(0, eco.grossPerHour) * s.satisfactionWeight * eco.satisfaction;
    if (plan === current) currentNet = value;
    if (value > best.value + 1e-9) best = { plan, value, net: eco.netPerHour };
  }
  return { plan: best.plan, gain: best.value - currentNet };
}

/** Little demand in the coming game days (late spring, November)? */
export function quietSeasonAhead(state: GameState): boolean {
  const today = dayIndex(state.world, state.simTime);
  let sum = 0;
  for (let d = 0; d < AUTOPILOT.quietDays; d++) {
    const doy = calendarOfDay(today + d).dayOfYear;
    sum += interestAt(SKI_INTEREST, doy) + interestAt(SUMMER_INTEREST, doy);
  }
  return sum / AUTOPILOT.quietDays < AUTOPILOT.quietInterest;
}

/** Expected extra income of an event, from today's economy (CHF). */
export function eventValue(state: GameState, id: EventId): number {
  const def = EVENTS[id];
  const eco = economyOf(state);
  const hours = (def.days * DAY_SECONDS) / 3600;
  return hours * (eco.grossPerHour * def.demand * 0.8 + eco.visitorsPerHour * (1 + def.demand) * def.revenuePerGuest);
}

/**
 * Events (permission «Veranstaltungen», marketing lead): the one with the
 * best expected surplus, if it covers its cost with a margin and fits the
 * budget. Never more than the event limit, never twice (world.ts rules).
 */
function decideEvent(state: GameState, report: ManagementReport | null, offline: boolean): void {
  const m = state.management;
  if (!m.autopilot.permissions.events || m.managers.marketing_lead <= 0) return;
  const b = autopilotBudget(state);
  let best: { id: EventId; value: number } | null = null;
  for (const id of EVENT_IDS) {
    if (eventAvailable(state, id) !== null || EVENTS[id].cost > b.budget) continue;
    const value = eventValue(state, id);
    if (value < EVENTS[id].cost * AUTOPILOT.eventPayback) continue;
    if (!best || value - EVENTS[id].cost > best.value - EVENTS[best.id].cost) best = { id, value };
  }
  if (!best) return;
  const result = planEvent(state, best.id, true);
  if (!result.ok) return;
  adopt(state, result.state);
  spend(state, report, result.cost);
  record(state, report, { t: state.simTime, action: 'event', target: best.id, amount: 1, cost: result.cost, reason: 'event', value: best.value, strategy: m.autopilot.strategy, offline });
}

/** Price and maintenance plan (every AUTOPILOT.operationsHours, mutable). */
export function decideOperations(state: GameState, report: ManagementReport | null, offline: boolean): void {
  const m = state.management;
  const ap = m.autopilot;
  const strategy = ap.strategy;
  if (ap.permissions.pricing && (m.managers.marketing_lead > 0 || m.managers.finance_manager > 0) && state.simTime >= m.priceHoldUntil) {
    const target = targetPriceFactor(state, strategy);
    const current = state.pricing.ticketFactor;
    if (Math.abs(target - current) > 1e-9) {
      // One step at a time – no price jumps.
      const step = BALANCE.pricing.step;
      const next = clampPriceFactor(current + Math.sign(target - current) * step);
      state.pricing = { ticketFactor: next };
      record(state, report, { t: state.simTime, action: 'price', target: 'price', amount: next, cost: 0, reason: priceReason(strategy), value: target, strategy, offline });
    }
  }
  if (ap.permissions.maintenance && m.managers.tech_lead > 0 && state.simTime >= m.planHoldUntil) {
    const { plan, gain } = targetPlan(state, strategy);
    if (plan !== m.maintenance.plan && gain > 1) {
      state.management = { ...state.management, maintenance: { ...state.management.maintenance, plan } };
      record(state, report, { t: state.simTime, action: 'plan', target: plan, amount: 0, cost: 0, reason: 'plan', value: gain, strategy, offline });
    }
  }
  decideEvent(state, report, offline);
}

/**
 * Runs the decisions that are due at the current simulated time (mutable).
 * Called by the simulation exactly at the decision times.
 */
export function runAutopilot(state: GameState, report: ManagementReport | null, mode: AutopilotMode): void {
  if (!autopilotActive(state, mode)) return;
  const offline = mode === 'offline';
  const now = state.simTime;
  if (now >= state.management.nextOperationsAt - 1e-6) {
    decideOperations(state, report, offline);
    state.management.nextOperationsAt = nextSlot(state.management.nextOperationsAt, AUTOPILOT.operationsHours * 3600, now);
  }
  if (now >= state.management.nextDecisionAt - 1e-6) {
    decideInvestment(state, report, offline);
    state.management.nextDecisionAt = nextSlot(state.management.nextDecisionAt, decisionInterval(state), now);
  }
}

/**
 * Next decision time on the fixed schedule (no drift from rounding of the
 * simulated time). A schedule that lies in the past – the autopilot was not
 * active for a while – restarts from now: missed decisions are not made up.
 */
function nextSlot(scheduled: number, interval: number, now: number): number {
  const next = scheduled + interval;
  return next > now + 1e-6 ? next : now + interval;
}

/** Department label of a log target (for the UI). */
export function departmentOfTarget(target: string): string | null {
  if (target in UPGRADE_DEPARTMENT) return DEPARTMENTS[UPGRADE_DEPARTMENT[target as UpgradeId]].name;
  if (target in STAFF_GROUPS) return DEPARTMENTS[STAFF_GROUPS[target as StaffGroupId].department].name;
  if (target in PROGRAMS) return DEPARTMENTS[PROGRAMS[target as ProgramId].department].name;
  return null;
}
