import { BALANCE } from '../config/balance';
import { UPGRADES } from '../config/upgrades';
import { clampPriceFactor } from '../economy';
import { emptyAccumulator, emptyCostsBy, emptyHistory, emptyRevenueBy } from '../history';
import { createInitialState, SAVE_VERSION } from '../state';
import {
  COST_IDS,
  REVENUE_IDS,
  UPGRADE_IDS,
  type GameState,
  type HistoryAccumulator,
  type HistoryDay,
  type HistorySample,
  type HistoryState,
} from '../types';
import { buildSeconds } from '../construction';
import { metMilestones } from '../milestones';
import { MILESTONES } from '../config/milestones';
import type { ConstructionProject, UpgradeId, UpgradeLevels } from '../types';
import { migrateRawState, SaveVersionError } from './migrations';
import { emptyManagement } from '../management';
import { normalizeAutopilot } from '../autopilot';
import {
  AUTOPILOT,
  AUTOPILOT_STRATEGY_IDS,
  MAINTENANCE,
  MAINTENANCE_PLAN_IDS,
  MANAGER_IDS,
  MANAGER_SEMINAR,
  MAX_EXTRA_STAFF,
  PROGRAM_IDS,
  PROGRAM_TUNING,
  STAFF_GROUP_IDS,
  type MaintenancePlanId,
} from '../config/staff';
import type { ManagementLogEntry, ManagementState, TrainingProject } from '../types';
import type { KeyValueStorage } from './storage';
import { DAY_SECONDS, EVENT_IDS, EVENTS, MAX_EVENTS, SNOW, type EventId } from '../config/world';
import { calendarStartDay, createWorld, dayIndex, effectiveSnow, seedFrom } from '../world';
import type { PlannedEvent, WorldState } from '../types';

export const SAVE_KEYS = {
  main: 'alpine-empire.save',
  backup: 'alpine-empire.save.backup',
  corrupt: 'alpine-empire.save.corrupt',
} as const;

export const SAVE_FORMAT = 'alpine-empire-save';

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  version: number;
  appVersion: string;
  savedAt: number;
  sessionId: string;
  checksum: string;
  state: GameState;
}

/** FNV-1a 32 bit – cheap integrity check against truncated/edited saves. */
export function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const num = (v: unknown, fallback: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function normalizeSample(raw: unknown): HistorySample | null {
  const r = obj(raw);
  if (typeof r.t !== 'number' || !Number.isFinite(r.t)) return null;
  return {
    t: num(r.t, 0, 0),
    s: num(r.s, 0, 0, BALANCE.history.daySeconds),
    visitors: num(r.visitors, 0, 0, 1e12),
    revenue: num(r.revenue, 0, 0, 1e15),
    costs: num(r.costs, 0, 0, 1e15),
    demand: num(r.demand, 0, 0, 1e9),
    satisfaction: num(r.satisfaction, 0, 0, 1),
    utilization: num(r.utilization, 0, 0, 1),
  };
}

function normalizeDay(raw: unknown): HistoryDay | null {
  const sample = normalizeSample(raw);
  if (!sample) return null;
  const r = obj(raw);
  const rb = obj(r.revenueBy);
  const cb = obj(r.costsBy);
  const revenueBy = emptyRevenueBy();
  for (const id of REVENUE_IDS) revenueBy[id] = num(rb[id], 0, 0, 1e15);
  const costsBy = emptyCostsBy();
  for (const id of COST_IDS) costsBy[id] = num(cb[id], 0, 0, 1e15);
  return { ...sample, revenueBy, costsBy };
}

function normalizeAccumulator(raw: unknown): HistoryAccumulator {
  const r = obj(raw);
  const a = emptyAccumulator();
  a.s = num(r.s, 0, 0, BALANCE.history.daySeconds);
  a.visitors = num(r.visitors, 0, 0, 1e12);
  a.revenue = num(r.revenue, 0, 0, 1e15);
  a.costs = num(r.costs, 0, 0, 1e15);
  a.demandSecs = num(r.demandSecs, 0, 0, 1e15);
  a.satisfactionSecs = num(r.satisfactionSecs, 0, 0, 1e15);
  a.utilizationSecs = num(r.utilizationSecs, 0, 0, 1e15);
  const rb = obj(r.revenueBy);
  const cb = obj(r.costsBy);
  for (const id of REVENUE_IDS) a.revenueBy[id] = num(rb[id], 0, 0, 1e15);
  for (const id of COST_IDS) a.costsBy[id] = num(cb[id], 0, 0, 1e15);
  return a;
}

/** History is optional data: anything broken is dropped, never fatal. */
export function normalizeHistory(raw: unknown): HistoryState {
  if (!raw || typeof raw !== 'object') return emptyHistory();
  const r = raw as Record<string, unknown>;
  const cfg = BALANCE.history;
  const samples = (Array.isArray(r.samples) ? r.samples : [])
    .map(normalizeSample)
    .filter((x): x is HistorySample => x !== null)
    .slice(-cfg.maxSamples);
  const days = (Array.isArray(r.days) ? r.days : [])
    .map(normalizeDay)
    .filter((x): x is HistoryDay => x !== null)
    .slice(-cfg.maxDays);
  return { samples, days, current: normalizeAccumulator(r.current), today: normalizeAccumulator(r.today) };
}

/**
 * Construction projects: unknown ids, duplicates and impossible levels are
 * dropped (the level can only ever move one step per project).
 */
export function normalizeProjects(raw: unknown, upgrades: UpgradeLevels): ConstructionProject[] {
  const list = Array.isArray(obj(raw).projects) ? (obj(raw).projects as unknown[]) : [];
  const seen = new Set<UpgradeId>();
  const out: ConstructionProject[] = [];
  for (const item of list) {
    const p = obj(item);
    const id = p.id as UpgradeId;
    if (typeof id !== 'string' || !(UPGRADE_IDS as readonly string[]).includes(id) || seen.has(id)) continue;
    const def = UPGRADES[id];
    if (def.kind === 'upgrade') continue;
    const toLevel = upgrades[id] + 1;
    if (toLevel > def.maxLevel || p.toLevel !== toLevel) continue;
    const fallback = buildSeconds(id, upgrades[id]);
    const duration = num(p.duration, fallback, 1, 30 * 24 * 3600);
    seen.add(id);
    out.push({ id, toLevel, cost: num(p.cost, 0, 0, 1e15), duration, progress: num(p.progress, 0, 0, duration) });
    if (out.length >= BALANCE.construction.maxProjects + 8) break;
  }
  return out;
}

function normalizeMilestones(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const m of MILESTONES) {
    const v = r[m.id];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[m.id] = v;
  }
  return out;
}

const LOG_ACTIONS = ['upgrade', 'hire', 'training', 'price', 'plan', 'event'] as const;
const LOG_REASONS = ['payback', 'satisfaction', 'growth', 'price_profit', 'price_growth', 'price_satisfaction', 'plan', 'full_build', 'event'] as const;

function normalizeLog(raw: unknown): ManagementLogEntry[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: ManagementLogEntry[] = [];
  for (const item of list.slice(-AUTOPILOT.logSize)) {
    const e = obj(item);
    if (!LOG_ACTIONS.includes(e.action as (typeof LOG_ACTIONS)[number]) || typeof e.target !== 'string') continue;
    if (!LOG_REASONS.includes(e.reason as (typeof LOG_REASONS)[number])) continue;
    out.push({
      t: num(e.t, 0, 0),
      action: e.action as ManagementLogEntry['action'],
      target: e.target.slice(0, 40),
      amount: num(e.amount, 0, -1e15, 1e15),
      cost: num(e.cost, 0, 0, 1e15),
      reason: e.reason as ManagementLogEntry['reason'],
      value: num(e.value, 0, -1e15, 1e15),
      strategy: (AUTOPILOT_STRATEGY_IDS as readonly string[]).includes(e.strategy as string) ? (e.strategy as ManagementLogEntry['strategy']) : 'balanced',
      offline: e.offline === true,
    });
  }
  return out;
}

/**
 * Staff, managers, training, maintenance and autopilot (save v5). Missing in
 * older saves → defaults: no additional staff, no managers, standard plan,
 * autopilot off. Investments by the autopilot are never switched on here.
 */
export function normalizeManagement(raw: unknown, simTime: number): ManagementState {
  const base = emptyManagement();
  if (!raw || typeof raw !== 'object') {
    base.nextDecisionAt = simTime;
    base.nextOperationsAt = simTime;
    return base;
  }
  const r = raw as Record<string, unknown>;
  const staffRaw = obj(r.staff);
  for (const id of STAFF_GROUP_IDS) base.staff[id] = Math.floor(num(staffRaw[id], 0, 0, MAX_EXTRA_STAFF));
  const mgrRaw = obj(r.managers);
  for (const id of MANAGER_IDS) base.managers[id] = Math.floor(num(mgrRaw[id], 0, 0, MANAGER_SEMINAR.maxLevel));
  const progRaw = obj(r.programs);
  for (const id of PROGRAM_IDS) base.programs[id] = Math.floor(num(progRaw[id], 0, 0, PROGRAM_TUNING.maxLevel));
  const training: TrainingProject[] = [];
  for (const item of Array.isArray(r.training) ? r.training : []) {
    const t = obj(item);
    const kind = t.kind === 'program' || t.kind === 'seminar' ? t.kind : null;
    if (!kind || typeof t.id !== 'string') continue;
    const valid = kind === 'program' ? (PROGRAM_IDS as readonly string[]).includes(t.id) : (MANAGER_IDS as readonly string[]).includes(t.id);
    if (!valid || training.some((x) => x.kind === kind && x.id === t.id)) continue;
    const current = kind === 'program' ? base.programs[t.id as (typeof PROGRAM_IDS)[number]] : base.managers[t.id as (typeof MANAGER_IDS)[number]];
    const max = kind === 'program' ? PROGRAM_TUNING.maxLevel : MANAGER_SEMINAR.maxLevel;
    // A seminar needs a hired manager; levels move one step per training.
    if ((kind === 'seminar' && current <= 0) || current + 1 > max || t.toLevel !== current + 1) continue;
    const duration = num(t.duration, 3600, 1, 30 * 24 * 3600);
    training.push({ kind, id: t.id as TrainingProject['id'], toLevel: current + 1, cost: num(t.cost, 0, 0, 1e15), duration, progress: num(t.progress, 0, 0, duration) });
    if (training.length >= PROGRAM_TUNING.slots) break;
  }
  base.training = training;
  const maint = obj(r.maintenance);
  base.maintenance = {
    plan: MAINTENANCE_PLAN_IDS.includes(maint.plan as MaintenancePlanId) ? (maint.plan as MaintenancePlanId) : 'standard',
    condition: num(maint.condition, MAINTENANCE.start, MAINTENANCE.min, MAINTENANCE.max),
  };
  base.autopilot = normalizeAutopilot(r.autopilot, base.autopilot);
  // Bookkeeping: never in the far future (a broken save must not block decisions forever).
  const time = (v: unknown, fallback: number) => num(v, fallback, 0, simTime + 7 * 24 * 3600);
  base.nextDecisionAt = time(r.nextDecisionAt, simTime);
  base.nextOperationsAt = time(r.nextOperationsAt, simTime);
  base.priceHoldUntil = time(r.priceHoldUntil, 0);
  base.planHoldUntil = time(r.planHoldUntil, 0);
  base.budgetDay = Math.floor(num(r.budgetDay, 0, 0));
  base.spentToday = num(r.spentToday, 0, 0, 1e15);
  base.log = normalizeLog(r.log);
  return base;
}

/**
 * Phase 06 world. A save without a world (0.5.0 and older, migrated to v6)
 * starts its calendar on 1 December at its current simTime – the resort
 * continues in winter, as before – with a weather seed from its creation
 * time and its snow spread over the three zones.
 */
export function normalizeWorld(raw: unknown, simTime: number, createdAt: number, snowDepth: number): WorldState {
  const r = obj(raw);
  const seed = typeof r.seed === 'number' && Number.isInteger(r.seed) && r.seed >= 0 && r.seed <= 0xffffffff ? r.seed : seedFrom(createdAt);
  // saves without a calendar (0.5.0 and older) start like a new game: first calm day from 16 December
  const world = createWorld(seed, num(r.epoch, simTime - calendarStartDay(seed) * DAY_SECONDS, simTime - 1e10, simTime));
  // Zones from the save (each clamped; a broken zone falls back to the
  // spread of the stored depth), or – without a world – from the stored depth.
  const scale = snowDepth / effectiveSnow(SNOW.start);
  const snow = Array.isArray(r.snow) ? (r.snow as unknown[]) : [];
  world.snow = [0, 1, 2].map((z) => num(snow[z], SNOW.start[z] * scale, 0, 1000)) as [number, number, number];
  const ev = obj(r.events);
  const today = dayIndex(world, simTime);
  const planned: PlannedEvent[] = [];
  for (const item of Array.isArray(ev.planned) ? ev.planned : []) {
    const e = obj(item);
    const id = e.id as EventId;
    if (!EVENT_IDS.includes(id) || planned.some((x) => x.id === id) || planned.length >= MAX_EVENTS) continue;
    const def = EVENTS[id];
    const planDay = Math.floor(num(e.planDay, today, 0, today));
    const openDay = Math.floor(num(e.openDay, planDay + def.prepDays, planDay, planDay + def.prepDays));
    planned.push({ id, planDay, openDay, endDay: openDay + def.days, cost: num(e.cost, def.cost, 0, 1e12), auto: bool(e.auto, false), earned: num(e.earned, 0, 0, 1e15) });
  }
  const last: WorldState['events']['last'] = {};
  const lastRaw = obj(ev.last);
  for (const id of EVENT_IDS) if (typeof lastRaw[id] === 'number') last[id] = Math.floor(num(lastRaw[id], 0, -1e6, today));
  world.events = { planned, last, held: Math.floor(num(ev.held, 0, 0, 1e9)) };
  return world;
}

/**
 * Turns arbitrary (migrated) JSON into a valid GameState. Missing or broken
 * fields fall back to defaults; unknown upgrade ids are dropped; levels are
 * clamped to the valid range. This makes adding fields in later versions safe.
 */
export function normalizeState(raw: unknown, now: number): GameState {
  if (!raw || typeof raw !== 'object') throw new Error('Spielstand ist kein Objekt.');
  const r = raw as Record<string, unknown>;
  const base = createInitialState(now);
  const upgradesRaw = (r.upgrades && typeof r.upgrades === 'object' ? r.upgrades : {}) as Record<string, unknown>;
  const statsRaw = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>;
  const tutRaw = (r.tutorial && typeof r.tutorial === 'object' ? r.tutorial : {}) as Record<string, unknown>;

  const upgrades = { ...base.upgrades };
  for (const id of UPGRADE_IDS) {
    upgrades[id] = Math.floor(num(upgradesRaw[id], 0, 0, UPGRADES[id].maxLevel));
  }

  if (typeof r.money !== 'number' || !Number.isFinite(r.money)) {
    throw new Error('Spielstand enthält keinen gültigen Kontostand.');
  }

  const state: GameState = {
    version: SAVE_VERSION,
    createdAt: num(r.createdAt, now, 0),
    // lastTickAt may be invalid – offline.ts handles that case explicitly.
    lastTickAt: num(r.lastTickAt, NaN),
    simTime: num(r.simTime, 0, 0),
    money: num(r.money, base.money, -1e15, 1e15),
    reputation: num(r.reputation, base.reputation, 0, 100),
    snowDepth: num(r.snowDepth, base.snowDepth, 0, 500),
    upgrades,
    pricing: { ticketFactor: clampPriceFactor(obj(r.pricing).ticketFactor) },
    stats: {
      totalVisitors: num(statsRaw.totalVisitors, 0, 0),
      totalRevenue: num(statsRaw.totalRevenue, 0, 0),
      totalCosts: num(statsRaw.totalCosts, 0, 0),
      upgradesBought: Math.floor(num(statsRaw.upgradesBought, 0, 0)),
      onlineSeconds: num(statsRaw.onlineSeconds, 0, 0),
      offlineSeconds: num(statsRaw.offlineSeconds, 0, 0),
    },
    history: normalizeHistory(r.history),
    tutorial: {
      introSeen: bool(tutRaw.introSeen, false),
      firstUpgradeDone: bool(tutRaw.firstUpgradeDone, false),
    },
    construction: { projects: normalizeProjects(r.construction, upgrades) },
    milestones: {},
    management: emptyManagement(),
    world: base.world,
  };
  state.management = normalizeManagement(r.management, state.simTime);
  state.world = normalizeWorld(r.world, state.simTime, state.createdAt, state.snowDepth);
  // The effective depth follows the zones. A migrated save keeps its stored
  // depth exactly (its zones were derived from it; loading again changes nothing).
  const effective = effectiveSnow(state.world.snow);
  if (Math.abs(effective - state.snowDepth) > 0.01) state.snowDepth = effective;
  // Older saves: milestones already met are recorded without a notice.
  state.milestones = normalizeMilestones(r.milestones) ?? metMilestones(state);
  return state;
}

export function serializeSave(state: GameState, meta: { appVersion: string; sessionId: string; savedAt: number }): string {
  const stateJson = JSON.stringify(state);
  const envelope: SaveEnvelope = {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    appVersion: meta.appVersion,
    savedAt: meta.savedAt,
    sessionId: meta.sessionId,
    checksum: checksum(stateJson),
    state,
  };
  return JSON.stringify(envelope);
}

export type ParseResult =
  | { ok: true; state: GameState; envelope: Omit<SaveEnvelope, 'state'> | null; migratedFrom: number | null }
  | { ok: false; error: string; tooNew?: boolean };

/** Parses a save string (local storage or imported file) defensively. */
export function parseSave(text: string, now: number): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Spielstand ist kein gültiges JSON.' };
  }
  if (!data || typeof data !== 'object') return { ok: false, error: 'Spielstand ist leer oder ungültig.' };
  const obj = data as Record<string, unknown>;

  let rawState: Record<string, unknown>;
  let envelope: Omit<SaveEnvelope, 'state'> | null = null;

  if (obj.format === SAVE_FORMAT) {
    if (!obj.state || typeof obj.state !== 'object') return { ok: false, error: 'Spielstand enthält keine Spieldaten.' };
    rawState = obj.state as Record<string, unknown>;
    if (typeof obj.checksum === 'string' && obj.checksum !== checksum(JSON.stringify(obj.state))) {
      return { ok: false, error: 'Prüfsumme stimmt nicht – Spielstand ist beschädigt.' };
    }
    const { state: _ignored, ...meta } = obj as unknown as SaveEnvelope;
    void _ignored;
    envelope = meta;
  } else {
    // Legacy / bare state object.
    rawState = obj;
  }

  const fromVersion = typeof rawState.version === 'number' ? rawState.version : 0;
  try {
    const migrated = migrateRawState({ ...rawState });
    const state = normalizeState(migrated, now);
    return { ok: true, state, envelope, migratedFrom: fromVersion < SAVE_VERSION ? fromVersion : null };
  } catch (err) {
    if (err instanceof SaveVersionError) return { ok: false, error: err.message, tooNew: true };
    return { ok: false, error: err instanceof Error ? err.message : 'Unbekannter Fehler beim Laden.' };
  }
}

export type LoadResult =
  | { kind: 'empty' }
  | { kind: 'loaded'; state: GameState; source: 'main' | 'backup'; warning?: string; envelope: Omit<SaveEnvelope, 'state'> | null }
  | { kind: 'error'; error: string; tooNew: boolean };

/**
 * Loads the main save, falling back to the backup. A corrupt main save is
 * preserved under SAVE_KEYS.corrupt so it is never silently lost.
 */
export function loadGame(storage: KeyValueStorage, now: number): LoadResult {
  const mainText = storage.getItem(SAVE_KEYS.main);
  const backupText = storage.getItem(SAVE_KEYS.backup);
  if (mainText === null && backupText === null) return { kind: 'empty' };

  if (mainText !== null) {
    const main = parseSave(mainText, now);
    if (main.ok) return { kind: 'loaded', state: main.state, source: 'main', envelope: main.envelope };
    if (main.tooNew) return { kind: 'error', error: main.error, tooNew: true };
    storage.setItem(SAVE_KEYS.corrupt, mainText);
    if (backupText !== null) {
      const backup = parseSave(backupText, now);
      if (backup.ok) {
        return {
          kind: 'loaded',
          state: backup.state,
          source: 'backup',
          envelope: backup.envelope,
          warning: `Hauptspielstand beschädigt (${main.error}) – Sicherung wurde geladen.`,
        };
      }
    }
    return { kind: 'error', error: main.error, tooNew: false };
  }

  const backup = parseSave(backupText as string, now);
  if (backup.ok) {
    return { kind: 'loaded', state: backup.state, source: 'backup', envelope: backup.envelope, warning: 'Sicherung wurde geladen.' };
  }
  return { kind: 'error', error: backup.error, tooNew: !!backup.tooNew };
}

/** Writes the save; the previous valid main save becomes the backup. */
function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
}

export const QUOTA_MESSAGE = 'Der Gerätespeicher für diese Website ist voll. Bitte exportiere deinen Spielstand als Sicherung.';

/**
 * Writes the save (keeping the previous one as backup). If the storage is
 * full, the backup is sacrificed so the current progress still fits.
 */
export function saveGame(
  storage: KeyValueStorage,
  state: GameState,
  meta: { appVersion: string; sessionId: string; savedAt: number },
): { ok: true; droppedBackup?: boolean } | { ok: false; error: string; quota: boolean } {
  const text = serializeSave(state, meta);
  let droppedBackup = false;
  try {
    const previous = storage.getItem(SAVE_KEYS.main);
    if (previous !== null && parseSave(previous, meta.savedAt).ok) {
      try {
        storage.setItem(SAVE_KEYS.backup, previous);
      } catch (err) {
        if (!isQuotaError(err)) throw err;
        storage.removeItem(SAVE_KEYS.backup);
        droppedBackup = true;
      }
    }
    try {
      storage.setItem(SAVE_KEYS.main, text);
    } catch (err) {
      if (!isQuotaError(err)) throw err;
      // last resort: free the backup slot and try once more
      storage.removeItem(SAVE_KEYS.backup);
      droppedBackup = true;
      storage.setItem(SAVE_KEYS.main, text);
    }
    return droppedBackup ? { ok: true, droppedBackup } : { ok: true };
  } catch (err) {
    if (isQuotaError(err)) return { ok: false, error: QUOTA_MESSAGE, quota: true };
    return { ok: false, error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.', quota: false };
  }
}

export function clearSave(storage: KeyValueStorage): void {
  storage.removeItem(SAVE_KEYS.main);
  storage.removeItem(SAVE_KEYS.backup);
}

/** Reads the session id of the currently stored main save without full parsing. */
export function readSaveSessionId(text: string | null): string | null {
  if (!text) return null;
  try {
    const obj = JSON.parse(text) as { sessionId?: unknown };
    return typeof obj.sessionId === 'string' ? obj.sessionId : null;
  } catch {
    return null;
  }
}
