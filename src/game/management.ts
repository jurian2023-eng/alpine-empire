import { currentConditions } from './world';
import {
  AUTOPILOT,
  AUTOPILOT_PERMISSION_IDS,
  CHANNEL_CAPS,
  CHANNELS,
  DEPARTMENTS,
  MAINTENANCE,
  MANAGER_IDS,
  MANAGER_SEMINAR,
  MANAGERS,
  MAX_EXTRA_STAFF,
  PROGRAM_IDS,
  PROGRAM_TUNING,
  PROGRAMS,
  STAFF_GROUP_IDS,
  STAFF_GROUPS,
  STAFF_TUNING,
  type Channel,
  type DepartmentId,
  type Effects,
  type MaintenancePlanId,
  type ManagerId,
  type ProgramId,
  type StaffGroupId,
  type UnlockRule,
} from './config/staff';
import { computeEconomy, computeSteadyEconomy, NO_MODIFIERS } from './economy';
import { UPGRADE_IDS, type Economy, type EconomyModifiers, type GameState, type ManagementReport, type ManagementState, type TrainingProject, type UpgradeLevels } from './types';

/**
 * Phase 05 – staff, managers, training and maintenance (pure rules).
 *
 * Aggregated simulation: every staff group is a number of additional
 * employees on top of the basic staffing the facilities bring along. Their
 * effect, the managers' and the trainings' are summed per channel and capped
 * (config/staff.ts → CHANNEL_CAPS), then handed to the economy as
 * EconomyModifiers. Nothing here depends on time except the trainings and the
 * maintenance condition, which advance with simulated time like construction.
 */

// --------------------------------------------------------------- state

export function emptyManagement(): ManagementState {
  const staff = {} as Record<StaffGroupId, number>;
  for (const id of STAFF_GROUP_IDS) staff[id] = 0;
  const managers = {} as Record<ManagerId, number>;
  for (const id of MANAGER_IDS) managers[id] = 0;
  const programs = {} as Record<ProgramId, number>;
  for (const id of PROGRAM_IDS) programs[id] = 0;
  const permissions = {} as ManagementState['autopilot']['permissions'];
  for (const id of AUTOPILOT_PERMISSION_IDS) permissions[id] = false;
  const d = AUTOPILOT.defaults;
  return {
    staff,
    managers,
    programs,
    training: [],
    maintenance: { plan: 'standard', condition: MAINTENANCE.start },
    autopilot: {
      enabled: false,
      offline: false,
      strategy: 'balanced',
      permissions,
      reserveHours: d.reserveHours,
      minBalance: d.minBalance,
      maxShare: d.maxShare,
      maxInvestment: d.maxInvestment,
      dailyLimit: d.dailyLimit,
    },
    nextDecisionAt: 0,
    nextOperationsAt: 0,
    priceHoldUntil: 0,
    planHoldUntil: 0,
    budgetDay: 0,
    spentToday: 0,
    log: [],
  };
}

export function cloneManagement(m: ManagementState): ManagementState {
  return {
    ...m,
    staff: { ...m.staff },
    managers: { ...m.managers },
    programs: { ...m.programs },
    training: m.training.map((t) => ({ ...t })),
    maintenance: { ...m.maintenance },
    autopilot: { ...m.autopilot, permissions: { ...m.autopilot.permissions } },
    log: m.log.slice(),
  };
}

export function emptyManagementReport(): ManagementReport {
  return { invested: 0, actions: [], actionCount: 0, trainings: [], hired: 0 };
}

// ----------------------------------------------------------- staffing

/** Basic staffing of a group (already paid through the facility costs). */
export function baseStaff(u: UpgradeLevels, id: StaffGroupId): number {
  return Math.max(0, Math.round(STAFF_GROUPS[id].base(u)));
}

/** Qualification of a group (0 … 3) = level of the program that trains it. */
export function qualification(m: ManagementState, id: StaffGroupId): number {
  for (const pid of PROGRAM_IDS) if (PROGRAMS[pid].groups.includes(id)) return m.programs[pid];
  return 0;
}

/** Employees at which additional staff reaches half of its effect. */
export function halfStaff(u: UpgradeLevels, id: StaffGroupId): number {
  return Math.max(STAFF_TUNING.halfMin, Math.round(baseStaff(u, id) * STAFF_TUNING.halfShare));
}

/**
 * Strength of a group (0 … 1): trained basic staff helps a little, every
 * additional employee helps with diminishing returns. Groups without work
 * (e.g. hotel staff without a hotel) have no effect.
 */
export function groupStrength(u: UpgradeLevels, m: ManagementState, id: StaffGroupId, extra = m.staff[id]): number {
  if (!STAFF_GROUPS[id].available(u)) return 0;
  const q = qualification(m, id);
  const t = STAFF_TUNING;
  const half = halfStaff(u, id);
  return Math.min(1, t.qualificationBase * q + (1 + t.qualificationBoost * q) * (extra / (extra + half)));
}

/** One-off hiring cost of `count` more employees of a group. */
export function hireCost(m: ManagementState, id: StaffGroupId, count = 1): number {
  const def = STAFF_GROUPS[id];
  let sum = 0;
  for (let i = 0; i < count; i++) sum += def.hireCost * Math.pow(def.hireGrowth, m.staff[id] + i);
  return Math.round(sum);
}

export function payroll(m: ManagementState): number {
  let sum = 0;
  for (const id of STAFF_GROUP_IDS) sum += m.staff[id] * STAFF_GROUPS[id].salary;
  for (const id of MANAGER_IDS) if (m.managers[id] > 0) sum += MANAGERS[id].salary;
  return sum;
}

export function staffSalaries(m: ManagementState): number {
  let sum = 0;
  for (const id of STAFF_GROUP_IDS) sum += m.staff[id] * STAFF_GROUPS[id].salary;
  return sum;
}

export function managerSalaries(m: ManagementState): number {
  let sum = 0;
  for (const id of MANAGER_IDS) if (m.managers[id] > 0) sum += MANAGERS[id].salary;
  return sum;
}

export function headcount(u: UpgradeLevels, m: ManagementState): { base: number; extra: number; managers: number } {
  let base = 0;
  let extra = 0;
  for (const id of STAFF_GROUP_IDS) {
    base += baseStaff(u, id);
    extra += m.staff[id];
  }
  let managers = 0;
  for (const id of MANAGER_IDS) if (m.managers[id] > 0) managers += 1;
  return { base, extra, managers };
}

// ------------------------------------------------------------- effects

export type ChannelTotals = Record<Channel, number>;

function emptyTotals(): ChannelTotals {
  const t = {} as ChannelTotals;
  for (const c of CHANNELS) t[c] = 0;
  return t;
}

function addEffects(totals: ChannelTotals, effects: Effects, scale = 1): void {
  for (const c of CHANNELS) {
    const v = effects[c];
    if (v !== undefined) totals[c] += v * scale;
  }
}

/** Effect of one group at its current strength (before the channel caps). */
export function groupEffects(u: UpgradeLevels, m: ManagementState, id: StaffGroupId, extra = m.staff[id]): ChannelTotals {
  const t = emptyTotals();
  addEffects(t, STAFF_GROUPS[id].effects, groupStrength(u, m, id, extra));
  return t;
}

export function managerEffects(id: ManagerId, level: number): Effects {
  if (level <= 0) return {};
  return MANAGERS[id].effects[Math.min(3, level) - 1];
}

/** Uncapped sums per channel from staff, managers and trainings. */
export function channelSums(u: UpgradeLevels, m: ManagementState): ChannelTotals {
  const t = emptyTotals();
  for (const id of STAFF_GROUP_IDS) addEffects(t, STAFF_GROUPS[id].effects, groupStrength(u, m, id));
  for (const id of MANAGER_IDS) addEffects(t, managerEffects(id, m.managers[id]));
  for (const id of PROGRAM_IDS) addEffects(t, PROGRAMS[id].effects, m.programs[id]);
  // The technical lead runs the workshop as a maintenance base (without him it works as in 0.4).
  if (m.managers.tech_lead > 0) t.reliability += MAINTENANCE.workshopPerLevel * u.workshop;
  return t;
}

/** Channel values after the caps (cost channels are capped from below). */
export function cappedChannels(sums: ChannelTotals): ChannelTotals {
  const t = emptyTotals();
  for (const c of CHANNELS) {
    const cap = CHANNEL_CAPS[c];
    t[c] = cap < 0 ? Math.max(cap, Math.min(0, sums[c])) : Math.min(cap, Math.max(0, sums[c]));
  }
  return t;
}

/** Static modifiers (everything but the maintenance condition) – see staticModifiers(). */
function buildModifiers(u: UpgradeLevels, m: ManagementState): { mods: EconomyModifiers; channels: ChannelTotals } {
  const ch = cappedChannels(channelSums(u, m));
  const plan = MAINTENANCE.plans[m.maintenance.plan];
  const mods: EconomyModifiers = {
    demand: 1 + ch.demand,
    liftCapacity: 1 + ch.liftCapacity,
    satisfaction: ch.satisfaction,
    costs: 1 + ch.costs,
    energy: 1 + ch.energy,
    maintenance: (1 + ch.maintenance) * plan.costFactor,
    vehicles: 1 + ch.vehicles,
    goods: 1 + ch.goods,
    snowmaking: 1 + ch.snowmaking,
    grooming: 1 + ch.grooming,
    snowQuality: ch.snowQuality,
    gastronomy: 1 + ch.gastronomy,
    lodging: 1 + ch.lodging,
    services: 1 + ch.services,
    pisteCapacity: 1 + ch.pisteCapacity,
    payroll: payroll(m),
    // Phase 06: managers use weather and seasons (see world.ts → buildConditions).
    snowmakingEffect: m.managers.piste_manager > 0 ? 1.15 : 1,
    windSensitivity: m.managers.tech_lead > 0 ? 0.9 : 1,
    seasonDemand: m.managers.marketing_lead > 0 ? 1.03 : 1,
  };
  return { mods, channels: ch };
}

/** Is the management of this resort untouched (no extra staff, managers, trainings, standard plan)? */
function isDefault(m: ManagementState): boolean {
  if (m.maintenance.plan !== 'standard') return false;
  // Indexed loops: this runs every simulated second.
  for (let i = 0; i < STAFF_GROUP_IDS.length; i++) if (m.staff[STAFF_GROUP_IDS[i]] !== 0) return false;
  for (let i = 0; i < MANAGER_IDS.length; i++) if (m.managers[MANAGER_IDS[i]] !== 0) return false;
  for (let i = 0; i < PROGRAM_IDS.length; i++) if (m.programs[PROGRAM_IDS[i]] !== 0) return false;
  return true;
}

// One-entry cache keyed on the values (states are mutated in place during a
// simulation run): levels, staff, managers, programs and the plan change
// rarely, the economy is evaluated every simulated second.
const KEY_LENGTH = UPGRADE_IDS.length + STAFF_GROUP_IDS.length + MANAGER_IDS.length + PROGRAM_IDS.length + 1;
let cacheKey: Float64Array | null = null;
let cacheValue: { mods: EconomyModifiers; channels: ChannelTotals } | null = null;
const PLAN_INDEX: Record<MaintenancePlanId, number> = { basic: 0, standard: 1, intensive: 2 };

function writeKey(key: Float64Array, u: UpgradeLevels, m: ManagementState): void {
  let i = 0;
  for (const id of UPGRADE_IDS) key[i++] = u[id];
  for (const id of STAFF_GROUP_IDS) key[i++] = m.staff[id];
  for (const id of MANAGER_IDS) key[i++] = m.managers[id];
  for (const id of PROGRAM_IDS) key[i++] = m.programs[id];
  key[i] = PLAN_INDEX[m.maintenance.plan];
}

function sameKey(key: Float64Array, u: UpgradeLevels, m: ManagementState): boolean {
  let i = 0;
  for (let j = 0; j < UPGRADE_IDS.length; j++) if (key[i++] !== u[UPGRADE_IDS[j]]) return false;
  for (let j = 0; j < STAFF_GROUP_IDS.length; j++) if (key[i++] !== m.staff[STAFF_GROUP_IDS[j]]) return false;
  for (let j = 0; j < MANAGER_IDS.length; j++) if (key[i++] !== m.managers[MANAGER_IDS[j]]) return false;
  for (let j = 0; j < PROGRAM_IDS.length; j++) if (key[i++] !== m.programs[PROGRAM_IDS[j]]) return false;
  return key[i] === PLAN_INDEX[m.maintenance.plan];
}

function cachedStatic(u: UpgradeLevels, m: ManagementState): { mods: EconomyModifiers; channels: ChannelTotals } {
  if (cacheKey && cacheValue && sameKey(cacheKey, u, m)) return cacheValue;
  const value = buildModifiers(u, m);
  const key = new Float64Array(KEY_LENGTH);
  writeKey(key, u, m);
  cacheKey = key;
  cacheValue = value;
  return value;
}

/** Capped effect channels of the current management (cached). Do not mutate. */
export function managementChannels(state: Pick<GameState, 'upgrades' | 'management'>): ChannelTotals {
  return cachedStatic(state.upgrades, state.management).channels;
}

/** Lift availability from the maintenance condition (1 at the start condition). */
export function reliabilityFactor(condition: number): number {
  return 1 + MAINTENANCE.capacityPerCondition * (condition - MAINTENANCE.start);
}

/**
 * Economy modifiers of a state: staff, managers, trainings, maintenance plan
 * and condition. An untouched management yields NO_MODIFIERS itself, so a
 * resort that does not use Phase 05 computes exactly as before.
 */
export function economyModifiers(state: Pick<GameState, 'upgrades' | 'management'>): EconomyModifiers {
  const m = state.management;
  const reliability = reliabilityFactor(m.maintenance.condition);
  if (reliability === 1 && isDefault(m)) return NO_MODIFIERS;
  const base = cachedStatic(state.upgrades, m).mods;
  if (reliability === 1) return base;
  return { ...base, liftCapacity: base.liftCapacity * reliability };
}

/**
 * Modifiers for forecasts: the lasting effects (staff, managers, training,
 * plan) without the momentary maintenance condition, so a forecast does not
 * change with every simulated minute.
 */
export function forecastModifiers(state: Pick<GameState, 'upgrades' | 'management'>): EconomyModifiers {
  const m = state.management;
  if (isDefault(m)) return NO_MODIFIERS;
  return cachedStatic(state.upgrades, m).mods;
}

/**
 * forecastModifiers for a hypothetical management (a probe copy): the same
 * values, but computed without replacing the one-entry cache that the
 * running simulation evaluates every second.
 */
export function probeModifiers(upgrades: UpgradeLevels, m: ManagementState): EconomyModifiers {
  if (isDefault(m)) return NO_MODIFIERS;
  return buildModifiers(upgrades, m).mods;
}

/**
 * The part of the management that only changes with levels, staff, managers,
 * programs or the plan – not with the condition. The simulation computes it
 * once per stretch between two events (completion, finished training,
 * autopilot decision) instead of every simulated second.
 */
export interface ManagementStatics {
  /** No extra staff, managers, programs; standard plan. */
  untouched: boolean;
  /** Static modifiers (NO_MODIFIERS when untouched). */
  base: EconomyModifiers;
  /** Reliability bonus of the maintenance target (0 when untouched). */
  bonus: number;
}

export function managementStatics(state: Pick<GameState, 'upgrades' | 'management'>): ManagementStatics {
  const m = state.management;
  if (isDefault(m)) return { untouched: true, base: NO_MODIFIERS, bonus: 0 };
  const c = cachedStatic(state.upgrades, m);
  return { untouched: false, base: c.mods, bonus: c.channels.reliability };
}

/** economyModifiers() from precomputed statics – the same values, the same objects. */
export function modifiersFrom(state: Pick<GameState, 'upgrades' | 'management'>, st: ManagementStatics): EconomyModifiers {
  const reliability = reliabilityFactor(state.management.maintenance.condition);
  if (reliability === 1 && st.untouched) return NO_MODIFIERS;
  // Untouched but off the start condition (rare): exactly as economyModifiers().
  const base = st.untouched ? cachedStatic(state.upgrades, state.management).mods : st.base;
  if (reliability === 1) return base;
  return { ...base, liftCapacity: base.liftCapacity * reliability };
}

/** Current economy of a state including staff, managers, training and maintenance. */
export function economyOf(state: Pick<GameState, 'upgrades' | 'management' | 'reputation' | 'snowDepth' | 'simTime' | 'pricing'> & { world?: GameState['world'] }): Economy {
  const mods = economyModifiers(state);
  // Phase 06: today's weather, season and snow (without a world: the constant winter of 0.5.0).
  return state.world ? computeEconomy(state, mods, currentConditions(state as Pick<GameState, 'world' | 'upgrades' | 'simTime'>, mods)) : computeEconomy(state, mods);
}

/** Long-term economy of a state including the lasting management effects. */
export function steadyEconomyOf(state: Pick<GameState, 'upgrades' | 'management' | 'reputation' | 'snowDepth' | 'simTime' | 'pricing'>): Economy {
  return computeSteadyEconomy(state, forecastModifiers(state));
}

/** Construction speed factor (Baupersonal, Bauleiter, Baukurs). */
export function constructionSpeed(state: Pick<GameState, 'upgrades' | 'management'>): number {
  const m = state.management;
  if (isDefault(m)) return 1;
  return 1 + cachedStatic(state.upgrades, m).channels.constructionSpeed;
}

// --------------------------------------------------------- maintenance

/** Condition the resort moves towards with the current plan, staff and load. */
export function maintenanceTarget(state: Pick<GameState, 'upgrades' | 'management'>, liftLoad: number): number {
  const m = state.management;
  // Wear only eats into the bonuses: with the standard plan (or better) a
  // resort never drops below the start condition – no penalty for updating.
  return targetWith(m, isDefault(m) ? 0 : cachedStatic(state.upgrades, m).channels.reliability, liftLoad);
}

/** maintenanceTarget() with the reliability bonus already known. */
function targetWith(m: ManagementState, bonus: number, liftLoad: number): number {
  const plan = MAINTENANCE.plans[m.maintenance.plan];
  const wear = MAINTENANCE.wear * Math.min(1, Math.max(0, (liftLoad - MAINTENANCE.wearFrom) / MAINTENANCE.wearRange));
  const floor = m.maintenance.plan === 'basic' ? MAINTENANCE.min : MAINTENANCE.start;
  return Math.min(MAINTENANCE.max, Math.max(floor, plan.target + bonus - wear));
}

/**
 * Exact exponential relaxation of the condition (stable for any step size).
 * `st`: precomputed statics of the simulation step (else computed here).
 */
export function stepCondition(state: GameState, dt: number, liftLoad: number, mods?: EconomyModifiers, st?: ManagementStatics): void {
  // Untouched management at the start condition (economyModifiers gave
  // NO_MODIFIERS): standard plan, no bonus, floor = start – nothing changes.
  if (mods === NO_MODIFIERS) return;
  const target = st ? targetWith(state.management, st.bonus, liftLoad) : maintenanceTarget(state, liftLoad);
  const c = state.management.maintenance;
  if (c.condition === target) return;
  const blend = 1 - Math.exp(-dt / MAINTENANCE.tau);
  c.condition += (target - c.condition) * blend;
  if (Math.abs(c.condition - target) < 1e-9) c.condition = target;
}

// ------------------------------------------------------------- unlocks

export function ruleMet(state: GameState, rule: UnlockRule): boolean {
  switch (rule.kind) {
    case 'level':
      return state.upgrades[rule.id] >= rule.level;
    case 'reputation':
      return state.reputation >= rule.value;
    case 'upgradesBought':
      return state.stats.upgradesBought >= rule.value;
    case 'revenue':
      return state.stats.totalRevenue >= rule.value;
    case 'managers':
      return MANAGER_IDS.filter((id) => id !== 'ceo' && state.management.managers[id] > 0).length >= rule.value;
  }
}

export function managerUnlocked(state: GameState, id: ManagerId): boolean {
  return MANAGERS[id].unlock.every((r) => ruleMet(state, r));
}

export function hasManager(m: ManagementState, id: ManagerId): boolean {
  return m.managers[id] > 0;
}

export function departmentManager(m: ManagementState, dep: DepartmentId): boolean {
  return m.managers[DEPARTMENTS[dep].manager] > 0;
}

// ------------------------------------------------------------- actions

export type ManagementFailure =
  | 'insufficient_funds'
  | 'locked'
  | 'max_reached'
  | 'not_hired'
  | 'already_hired'
  | 'in_training'
  | 'no_slot'
  | 'nothing_to_do'
  | 'invalid';

export type ManagementResult = { ok: true; state: GameState; cost: number } | { ok: false; reason: ManagementFailure };

function withManagement(state: GameState, mutate: (m: ManagementState, next: GameState) => void): GameState {
  const next = { ...state, management: cloneManagement(state.management) };
  mutate(next.management, next);
  return next;
}

export function hireStaff(state: GameState, id: StaffGroupId, count = 1): ManagementResult {
  if (!STAFF_GROUP_IDS.includes(id) || !(count >= 1) || !Number.isInteger(count)) return { ok: false, reason: 'invalid' };
  if (!STAFF_GROUPS[id].available(state.upgrades)) return { ok: false, reason: 'nothing_to_do' };
  if (state.management.staff[id] + count > MAX_EXTRA_STAFF) return { ok: false, reason: 'max_reached' };
  const cost = hireCost(state.management, id, count);
  if (cost > state.money) return { ok: false, reason: 'insufficient_funds' };
  const next = withManagement(state, (m) => {
    m.staff[id] += count;
  });
  next.money = state.money - cost;
  return { ok: true, state: next, cost };
}

/** Dismissal is free; the hiring cost is not refunded. */
export function dismissStaff(state: GameState, id: StaffGroupId, count = 1): ManagementResult {
  if (!STAFF_GROUP_IDS.includes(id) || !(count >= 1) || !Number.isInteger(count)) return { ok: false, reason: 'invalid' };
  if (state.management.staff[id] < count) return { ok: false, reason: 'nothing_to_do' };
  return {
    ok: true,
    cost: 0,
    state: withManagement(state, (m) => {
      m.staff[id] -= count;
    }),
  };
}

export function hireManager(state: GameState, id: ManagerId): ManagementResult {
  if (!MANAGER_IDS.includes(id)) return { ok: false, reason: 'invalid' };
  if (state.management.managers[id] > 0) return { ok: false, reason: 'already_hired' };
  if (!managerUnlocked(state, id)) return { ok: false, reason: 'locked' };
  const cost = MANAGERS[id].hireCost;
  if (cost > state.money) return { ok: false, reason: 'insufficient_funds' };
  const next = withManagement(state, (m) => {
    m.managers[id] = 1;
  });
  next.money = state.money - cost;
  return { ok: true, state: next, cost };
}

/** Dismissing a manager ends a running seminar of that manager; the CEO's departure stops the autopilot. */
export function dismissManager(state: GameState, id: ManagerId): ManagementResult {
  if (!MANAGER_IDS.includes(id)) return { ok: false, reason: 'invalid' };
  if (state.management.managers[id] <= 0) return { ok: false, reason: 'not_hired' };
  return {
    ok: true,
    cost: 0,
    state: withManagement(state, (m) => {
      m.managers[id] = 0;
      m.training = m.training.filter((t) => !(t.kind === 'seminar' && t.id === id));
      if (id === 'ceo') m.autopilot.enabled = false;
    }),
  };
}

export interface TrainingOffer {
  kind: TrainingProject['kind'];
  id: ProgramId | ManagerId;
  toLevel: number;
  cost: number;
  duration: number;
}

export function programAvailable(state: GameState, id: ProgramId): boolean {
  return PROGRAMS[id].groups.some((g) => STAFF_GROUPS[g].available(state.upgrades));
}

/** Next level of a program or seminar, or why it is not possible. */
export function trainingOffer(state: GameState, kind: TrainingProject['kind'], id: ProgramId | ManagerId): TrainingOffer | ManagementFailure {
  const m = state.management;
  if (m.training.some((t) => t.kind === kind && t.id === id)) return 'in_training';
  if (kind === 'program') {
    if (!PROGRAM_IDS.includes(id as ProgramId)) return 'invalid';
    const pid = id as ProgramId;
    if (!programAvailable(state, pid)) return 'nothing_to_do';
    const level = m.programs[pid];
    if (level >= PROGRAM_TUNING.maxLevel) return 'max_reached';
    return {
      kind,
      id,
      toLevel: level + 1,
      cost: Math.round(PROGRAMS[pid].cost * Math.pow(PROGRAM_TUNING.costGrowth, level)),
      duration: PROGRAM_TUNING.hours[level] * 3600,
    };
  }
  if (!MANAGER_IDS.includes(id as ManagerId)) return 'invalid';
  const mid = id as ManagerId;
  const level = m.managers[mid];
  if (level <= 0) return 'not_hired';
  if (level >= MANAGER_SEMINAR.maxLevel) return 'max_reached';
  return {
    kind,
    id,
    toLevel: level + 1,
    cost: Math.round(MANAGERS[mid].hireCost * MANAGER_SEMINAR.costFactor[level]),
    duration: MANAGER_SEMINAR.hours[level] * 3600,
  };
}

export function startTraining(state: GameState, kind: TrainingProject['kind'], id: ProgramId | ManagerId): ManagementResult {
  const offer = trainingOffer(state, kind, id);
  if (typeof offer === 'string') return { ok: false, reason: offer };
  if (state.management.training.length >= PROGRAM_TUNING.slots) return { ok: false, reason: 'no_slot' };
  if (offer.cost > state.money) return { ok: false, reason: 'insufficient_funds' };
  const next = withManagement(state, (m) => {
    m.training.push({ kind, id, toLevel: offer.toLevel, cost: offer.cost, duration: offer.duration, progress: 0 });
  });
  next.money = state.money - offer.cost;
  return { ok: true, state: next, cost: offer.cost };
}

export function setMaintenancePlan(state: GameState, plan: MaintenancePlanId, manual = true): ManagementResult {
  if (!(plan in MAINTENANCE.plans)) return { ok: false, reason: 'invalid' };
  if (state.management.maintenance.plan === plan) return { ok: false, reason: 'nothing_to_do' };
  return {
    ok: true,
    cost: 0,
    state: withManagement(state, (m) => {
      m.maintenance.plan = plan;
      if (manual) m.planHoldUntil = state.simTime + AUTOPILOT.manualHoldHours * 3600;
    }),
  };
}

// ------------------------------------------------------------ training

/** Seconds until the next training or seminar finishes (Infinity if none). */
export function nextTrainingIn(state: GameState): number {
  let next = Infinity;
  for (const t of state.management.training) next = Math.min(next, Math.max(0, t.duration - t.progress));
  return next;
}

/**
 * Advances trainings by dt (mutable). A finished program raises its level,
 * a finished seminar the manager's level – exactly once. Callers split their
 * steps at completion times (nextTrainingIn), like construction.
 */
export function progressTraining(state: GameState, dt: number, report: ManagementReport | null, at: number): boolean {
  const m = state.management;
  if (m.training.length === 0) return false;
  let completed = false;
  const keep: TrainingProject[] = [];
  for (const t of m.training) {
    const progress = Math.min(t.duration, t.progress + dt);
    if (progress >= t.duration - 1e-6) {
      if (t.kind === 'program') {
        const pid = t.id as ProgramId;
        m.programs[pid] = Math.max(m.programs[pid], Math.min(PROGRAM_TUNING.maxLevel, t.toLevel));
      } else {
        const mid = t.id as ManagerId;
        // A dismissed manager does not come back through a finished seminar.
        if (m.managers[mid] > 0) m.managers[mid] = Math.max(m.managers[mid], Math.min(MANAGER_SEMINAR.maxLevel, t.toLevel));
      }
      report?.trainings.push({ kind: t.kind, id: t.id, level: t.toLevel, at });
      completed = true;
    } else keep.push(progress === t.progress ? t : { ...t, progress });
  }
  m.training = keep;
  return completed;
}

/**
 * People per visible role for the 3D view (basic staffing + additional
 * staff). Construction crews show up on running projects at least.
 */
export function staffByRole(state: Pick<GameState, 'upgrades' | 'management' | 'construction'>): Record<'lift' | 'technician' | 'service' | 'instructor' | 'construction' | 'rescue', number> {
  const n = (id: StaffGroupId) => baseStaff(state.upgrades, id) + state.management.staff[id];
  return {
    lift: n('lift'),
    technician: n('ropeway_tech') + n('maintenance') + n('groomer_driver') + n('snow_master'),
    service: n('gastro') + n('hotel'),
    instructor: n('instructor'),
    construction: Math.max(n('construction'), 2 * state.construction.projects.length),
    rescue: n('rescue'),
  };
}
