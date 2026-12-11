import { describe, expect, it } from 'vitest';
import {
  CHANNEL_CAPS,
  CHANNELS,
  DEPARTMENT_IDS,
  DEPARTMENTS,
  MAINTENANCE,
  MANAGER_IDS,
  MANAGERS,
  MAX_EXTRA_STAFF,
  PROGRAM_IDS,
  PROGRAM_TUNING,
  STAFF_GROUP_IDS,
  STAFF_GROUPS,
  type StaffGroupId,
} from '../../src/game/config/staff';
import { UPGRADES } from '../../src/game/config/upgrades';
import { computeEconomy, NO_MODIFIERS } from '../../src/game/economy';
import { currentConditions } from '../../src/game/world';
import {
  baseStaff,
  cappedChannels,
  channelSums,
  constructionSpeed,
  dismissManager,
  dismissStaff,
  economyModifiers,
  economyOf,
  groupStrength,
  hireCost,
  hireManager,
  hireStaff,
  managementChannels,
  managerUnlocked,
  maintenanceTarget,
  payroll,
  setMaintenancePlan,
  startTraining,
  steadyEconomyOf,
  stepCondition,
  trainingOffer,
} from '../../src/game/management';
import { computeOfflineProgress } from '../../src/game/offline';
import { normalizeManagement } from '../../src/game/save/saveSystem';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import { UPGRADE_IDS, type GameState, type UpgradeId } from '../../src/game/types';
import { purchaseUpgrade } from '../../src/game/upgrades';

const NOW = 1_800_000_000_000;
const HOUR = 3600;

const MID: Partial<Record<UpgradeId, number>> = {
  lift_capacity: 5, piste_grooming: 3, snowmaking: 2, kiosk: 3, marketing: 3, parking: 3, chairlift: 2, blue_piste: 2,
  restaurant: 2, rental: 2, workshop: 1, guesthouse: 1, larch_lift: 1, larch_piste: 1,
};

function mid(money = 1_000_000): GameState {
  const s = createInitialState(NOW);
  for (const [id, l] of Object.entries(MID)) s.upgrades[id as UpgradeId] = l as number;
  s.reputation = 65;
  s.stats.totalVisitors = 80_000;
  s.stats.upgradesBought = 40;
  s.stats.totalRevenue = 2e6;
  s.money = money;
  return s;
}

function full(): GameState {
  const s = mid(1e9);
  for (const id of UPGRADE_IDS) s.upgrades[id] = UPGRADES[id].maxLevel;
  s.reputation = 95;
  s.stats.totalVisitors = 3e6;
  s.stats.upgradesBought = 200;
  s.stats.totalRevenue = 1e8;
  return s;
}

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

const staffCosts = (s: GameState) => economyOf(s).costs.find((c) => c.id === 'staff')!.perHour;

describe('configuration', () => {
  it('has 12 staff groups, 8 departments, 8 department managers plus the CEO, 8 programs', () => {
    expect(STAFF_GROUP_IDS).toHaveLength(12);
    expect(DEPARTMENT_IDS).toHaveLength(8);
    expect(MANAGER_IDS).toHaveLength(9);
    expect(PROGRAM_IDS).toHaveLength(8);
    for (const dep of DEPARTMENT_IDS) expect(MANAGER_IDS).toContain(DEPARTMENTS[dep].manager);
    for (const id of STAFF_GROUP_IDS) {
      const g = STAFF_GROUPS[id];
      expect(g.salary, id).toBeGreaterThan(0);
      expect(g.hireCost, id).toBeGreaterThan(0);
      expect(DEPARTMENT_IDS, id).toContain(g.department);
      expect(Object.keys(g.effects).length, id).toBeGreaterThan(0);
    }
  });

  it('every manager has distinct, concrete effects on each level', () => {
    const signatures = new Set<string>();
    for (const id of MANAGER_IDS) {
      const def = MANAGERS[id];
      expect(def.effects, id).toHaveLength(3);
      expect(def.hireCost, id).toBeGreaterThan(0);
      expect(def.salary, id).toBeGreaterThan(0);
      expect(def.unlock.length, id).toBeGreaterThan(0);
      signatures.add(Object.keys(def.effects[0]).sort().join(','));
      // effects grow with experience
      for (const ch of Object.keys(def.effects[0]) as (keyof (typeof def.effects)[0])[]) {
        expect(Math.abs(def.effects[2][ch] ?? 0), `${id}.${ch}`).toBeGreaterThan(Math.abs(def.effects[0][ch] ?? 0));
      }
    }
    // no two managers do the same job
    expect(signatures.size).toBeGreaterThanOrEqual(8);
  });
});

describe('basic staffing and payroll', () => {
  it('a new or untouched resort has no extra staff, no payroll and computes exactly as without Phase 05', () => {
    const s = mid();
    expect(payroll(s.management)).toBe(0);
    expect(economyModifiers(s)).toBe(NO_MODIFIERS);
    expect(economyOf(s)).toEqual(computeEconomy(s, NO_MODIFIERS, currentConditions(s, NO_MODIFIERS)));
    expect(constructionSpeed(s)).toBe(1);
  });

  it('basic staff grows with the facilities and is already part of the facility costs', () => {
    const start = createInitialState(NOW);
    const s = mid();
    for (const id of STAFF_GROUP_IDS) expect(baseStaff(s.upgrades, id), id).toBeGreaterThanOrEqual(baseStaff(start.upgrades, id));
    expect(baseStaff(s.upgrades, 'lift')).toBeGreaterThan(baseStaff(start.upgrades, 'lift'));
    // the staff cost item is unchanged as long as nobody is hired
    expect(staffCosts(s)).toBe(computeEconomy(s, NO_MODIFIERS, currentConditions(s, NO_MODIFIERS)).costs.find((c) => c.id === 'staff')!.perHour);
  });

  it('extra staff costs a growing one-off fee plus a salary in the staff cost item', () => {
    const s = mid();
    const first = hireCost(s.management, 'lift', 1);
    const r = ok(hireStaff(s, 'lift', 3));
    expect(r.cost).toBe(hireCost(s.management, 'lift', 3));
    expect(r.cost).toBeGreaterThan(3 * first);
    expect(r.state.money).toBe(s.money - r.cost);
    expect(hireCost(r.state.management, 'lift', 1)).toBeGreaterThan(first);
    expect(staffCosts(r.state) - staffCosts(s)).toBeCloseTo(3 * STAFF_GROUPS.lift.salary, 6);
    expect(s.management.staff.lift).toBe(0); // pure
  });

  it('hiring fails without money, without work for the group and above the maximum', () => {
    const s = mid(100);
    expect(hireStaff(s, 'lift', 1)).toEqual({ ok: false, reason: 'insufficient_funds' });
    const start = createInitialState(NOW);
    start.money = 1e9;
    expect(hireStaff(start, 'hotel', 1)).toEqual({ ok: false, reason: 'nothing_to_do' });
    const rich = mid(1e15);
    rich.management.staff.lift = MAX_EXTRA_STAFF;
    expect(hireStaff(rich, 'lift', 1)).toEqual({ ok: false, reason: 'max_reached' });
    expect(hireStaff(rich, 'lift', 0)).toEqual({ ok: false, reason: 'invalid' });
    expect(hireStaff(rich, 'nobody' as StaffGroupId, 1)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('dismissing is free, ends the salary and refunds nothing', () => {
    const hired = ok(hireStaff(mid(), 'gastro', 4)).state;
    const r = ok(dismissStaff(hired, 'gastro', 4));
    expect(r.cost).toBe(0);
    expect(r.state.money).toBe(hired.money);
    expect(payroll(r.state.management)).toBe(0);
    expect(dismissStaff(r.state, 'gastro', 1)).toEqual({ ok: false, reason: 'nothing_to_do' });
  });
});

describe('effects', () => {
  it('extra staff has diminishing returns and a measurable benefit', () => {
    const s = mid();
    const strengths = [0, 2, 4, 8, 16, 32].map((n) => groupStrength(s.upgrades, s.management, 'lift', n));
    for (let i = 1; i < strengths.length; i++) expect(strengths[i]).toBeGreaterThan(strengths[i - 1]);
    expect(strengths[2] - strengths[1]).toBeLessThan(strengths[1] - strengths[0]);
    const hired = ok(hireStaff(s, 'lift', 6)).state;
    expect(economyOf(hired).liftCapacity).toBeGreaterThan(economyOf(s).liftCapacity);
  });

  it('every channel is capped, also with everything maxed out', () => {
    const s = full();
    for (const id of STAFF_GROUP_IDS) s.management.staff[id] = MAX_EXTRA_STAFF;
    for (const id of MANAGER_IDS) s.management.managers[id] = 3;
    for (const id of PROGRAM_IDS) s.management.programs[id] = PROGRAM_TUNING.maxLevel;
    const raw = channelSums(s.upgrades, s.management);
    const capped = cappedChannels(raw);
    for (const ch of CHANNELS) {
      const cap = CHANNEL_CAPS[ch];
      if (cap >= 0) expect(capped[ch], ch).toBeLessThanOrEqual(cap + 1e-12);
      else expect(capped[ch], ch).toBeGreaterThanOrEqual(cap - 1e-12);
    }
    const mods = economyModifiers(s);
    expect(mods.demand).toBeLessThanOrEqual(1 + CHANNEL_CAPS.demand + 1e-9);
    expect(mods.liftCapacity).toBeLessThanOrEqual((1 + CHANNEL_CAPS.liftCapacity) * (1 + MAINTENANCE.capacityPerCondition * (MAINTENANCE.max - MAINTENANCE.start)) + 1e-9);
    expect(mods.costs).toBeGreaterThanOrEqual(1 + CHANNEL_CAPS.costs - 1e-9);
    expect(Number.isFinite(economyOf(s).netPerHour)).toBe(true);
  });

  it('managers unlock with progress and each one changes the economy', () => {
    const start = createInitialState(NOW);
    start.money = 1e9;
    for (const id of MANAGER_IDS) {
      expect(managerUnlocked(start, id), id).toBe(false);
      expect(hireManager(start, id)).toEqual({ ok: false, reason: 'locked' });
    }
    const s = full();
    s.money = 1e9;
    const base = steadyEconomyOf(s);
    for (const id of MANAGER_IDS) {
      if (id === 'ceo') continue; // needs three managers first (next test)
      expect(managerUnlocked(s, id), id).toBe(true);
      const r = ok(hireManager(s, id));
      expect(r.cost).toBe(MANAGERS[id].hireCost);
      expect(hireManager(r.state, id)).toEqual({ ok: false, reason: 'already_hired' });
      const changed = managementChannels(r.state);
      expect(CHANNELS.some((ch) => changed[ch] !== 0), id).toBe(true);
      const eco = steadyEconomyOf(r.state);
      // salary is paid; the effect has to show somewhere in the economy
      expect(eco.costsPerHour, id).not.toBe(base.costsPerHour);
    }
  });

  it('the CEO needs three managers and reputation; dismissing the CEO switches the autopilot off', () => {
    const s = full();
    expect(managerUnlocked(s, 'ceo')).toBe(false);
    s.management.managers.lift_manager = 1;
    s.management.managers.piste_manager = 1;
    expect(managerUnlocked(s, 'ceo')).toBe(false);
    s.management.managers.tech_lead = 1;
    expect(managerUnlocked(s, 'ceo')).toBe(true);
    const hired = ok(hireManager(s, 'ceo')).state;
    hired.management.autopilot.enabled = true;
    const gone = ok(dismissManager(hired, 'ceo')).state;
    expect(gone.management.managers.ceo).toBe(0);
    expect(gone.management.autopilot.enabled).toBe(false);
    expect(dismissManager(gone, 'ceo')).toEqual({ ok: false, reason: 'not_hired' });
  });

  it('construction crews and the Bauleiter shorten construction time', () => {
    const s = mid(1e9);
    s.management.managers.construction_lead = 1;
    const hired = ok(hireStaff(s, 'construction', 6)).state;
    expect(constructionSpeed(hired)).toBeGreaterThan(1);
    const order = (st: GameState) => ok(purchaseUpgrade(st, 'ski_school')).state;
    const duration = order(mid(1e9)).construction.projects[0].duration;
    const slow = advance(order(mid(1e9)), duration / 2).state;
    const fast = advance(order(hired), duration / 2).state;
    const progress = (st: GameState) => st.construction.projects[0]?.progress ?? Infinity;
    expect(progress(fast)).toBeGreaterThan(progress(slow));
  });
});

describe('training', () => {
  it('costs money, takes time, completes exactly once and raises the level', () => {
    const s = mid();
    const offer = trainingOffer(s, 'program', 'lift_training');
    if (typeof offer === 'string') throw new Error(offer);
    const r = ok(startTraining(s, 'program', 'lift_training'));
    expect(r.state.money).toBe(s.money - offer.cost);
    expect(startTraining(r.state, 'program', 'lift_training')).toEqual({ ok: false, reason: 'in_training' });
    const half = advance(r.state, offer.duration / 2).state;
    expect(half.management.programs.lift_training).toBe(0);
    const done = advance(half, offer.duration).state;
    expect(done.management.programs.lift_training).toBe(1);
    expect(done.management.training).toEqual([]);
    // the trained basic staff works better
    expect(groupStrength(done.upgrades, done.management, 'lift')).toBeGreaterThan(groupStrength(s.upgrades, s.management, 'lift'));
    const later = advance(done, 10 * HOUR).state;
    expect(later.management.programs.lift_training).toBe(1);
  });

  it('has limited slots, a maximum level and growing prices', () => {
    let s = mid(1e12);
    s = ok(startTraining(s, 'program', 'lift_training')).state;
    s = ok(startTraining(s, 'program', 'tech_training')).state;
    expect(startTraining(s, 'program', 'piste_training')).toEqual({ ok: false, reason: 'no_slot' });
    const t = mid(1e12);
    const costs: number[] = [];
    for (let level = 0; level < PROGRAM_TUNING.maxLevel; level++) {
      t.management.programs.service_training = level;
      const o = trainingOffer(t, 'program', 'service_training');
      if (typeof o === 'string') throw new Error(o);
      costs.push(o.cost);
    }
    expect(costs[1]).toBeGreaterThan(costs[0]);
    expect(costs[2]).toBeGreaterThan(costs[1]);
    t.management.programs.service_training = PROGRAM_TUNING.maxLevel;
    expect(trainingOffer(t, 'program', 'service_training')).toBe('max_reached');
  });

  it('a manager seminar raises the experience level; it needs a hired manager', () => {
    const s = mid(1e9);
    expect(trainingOffer(s, 'seminar', 'lift_manager')).toBe('not_hired');
    s.management.managers.lift_manager = 1;
    const r = ok(startTraining(s, 'seminar', 'lift_manager'));
    const done = computeOfflineProgress(r.state, NOW + 8 * HOUR * 1000).state;
    expect(done.management.managers.lift_manager).toBe(2);
  });

  it('finishes during an absence and appears in the report', () => {
    const r = ok(startTraining(mid(), 'program', 'sales_training'));
    const off = computeOfflineProgress(r.state, NOW + 3 * HOUR * 1000);
    expect(off.state.management.programs.sales_training).toBe(1);
    expect(off.report.management.trainings.map((t) => t.id)).toEqual(['sales_training']);
  });
});

describe('maintenance', () => {
  it('a standard resort keeps its condition over a long absence (no failures from being away)', () => {
    const s = mid();
    const later = computeOfflineProgress(s, NOW + 24 * HOUR * 1000).state;
    expect(later.management.maintenance.condition).toBeGreaterThanOrEqual(MAINTENANCE.start - 1e-9);
  });

  it('the minimal plan saves costs but lowers condition and lift availability; the technical lead improves it', () => {
    const s = mid();
    const basic = ok(setMaintenancePlan(s, 'basic')).state;
    expect(basic.management.planHoldUntil).toBeGreaterThan(s.simTime);
    const aged = advance(basic, 12 * HOUR).state;
    expect(aged.management.maintenance.condition).toBeLessThan(MAINTENANCE.start);
    expect(aged.management.maintenance.condition).toBeGreaterThanOrEqual(MAINTENANCE.min);
    expect(economyOf(aged).liftCapacity).toBeLessThan(economyOf({ ...aged, management: s.management }).liftCapacity);
    const maintenanceCost = (st: GameState) => economyOf(st).costs.find((c) => c.id === 'maintenance')!.perHour;
    expect(maintenanceCost(basic)).toBeLessThan(maintenanceCost(s));
    const led = mid();
    led.management.managers.tech_lead = 1;
    expect(maintenanceTarget(led, 0.5)).toBeGreaterThan(maintenanceTarget(s, 0.5));
  });

  it('the condition relaxes smoothly and stays within its limits', () => {
    const s = mid();
    s.management.maintenance.plan = 'intensive';
    for (let i = 0; i < 100; i++) stepCondition(s, 3600, 2);
    expect(s.management.maintenance.condition).toBeLessThanOrEqual(MAINTENANCE.max);
    expect(s.management.maintenance.condition).toBeGreaterThanOrEqual(MAINTENANCE.start);
  });
});

describe('save normalization of the management', () => {
  it('repairs corrupt or manipulated values and never enables automation by accident', () => {
    const m = normalizeManagement(
      {
        staff: { lift: 1e9, gastro: -4, hotel: 'x', nobody: 3 },
        managers: { ceo: 7, lift_manager: 2.6, tech_lead: -1 },
        programs: { lift_training: 99 },
        training: [{ kind: 'program', id: 'lift_training', toLevel: 2, cost: 1, duration: 3600, progress: 10 }, { kind: 'seminar', id: 'ghost' }, null],
        maintenance: { plan: 'luxury', condition: 5 },
        autopilot: { enabled: 1, offline: 'true', strategy: 'gamble', permissions: { pricing: 'yes' }, maxShare: 2 },
        nextDecisionAt: Infinity,
        spentToday: -1e9,
        log: Array.from({ length: 500 }, () => ({ t: 1, action: 'hack', target: 'x', amount: 1, cost: 1 })),
      },
      1000,
    );
    expect(m.staff.lift).toBe(MAX_EXTRA_STAFF);
    expect(m.staff.gastro).toBe(0);
    expect(m.staff.hotel).toBe(0);
    expect('nobody' in m.staff).toBe(false);
    expect(m.managers.ceo).toBe(3);
    expect(m.managers.tech_lead).toBe(0);
    expect(Number.isInteger(m.managers.lift_manager)).toBe(true);
    expect(m.programs.lift_training).toBe(PROGRAM_TUNING.maxLevel);
    expect(m.training.length).toBeLessThanOrEqual(PROGRAM_TUNING.slots);
    expect(m.maintenance.plan).toBe('standard');
    expect(m.maintenance.condition).toBeLessThanOrEqual(MAINTENANCE.max);
    expect(m.autopilot.enabled).toBe(false);
    expect(m.autopilot.offline).toBe(false);
    expect(m.autopilot.permissions.pricing).toBe(false);
    expect(m.autopilot.maxShare).toBeLessThan(1);
    expect(Number.isFinite(m.nextDecisionAt)).toBe(true);
    expect(m.spentToday).toBeGreaterThanOrEqual(0);
    expect(m.log.length).toBeLessThanOrEqual(40);
  });

  it('missing management (older saves) gives the untouched default', () => {
    const m = normalizeManagement(undefined, 0);
    expect(payroll(m)).toBe(0);
    expect(m.autopilot.enabled).toBe(false);
    expect(m.maintenance).toEqual({ plan: 'standard', condition: MAINTENANCE.start });
  });
});
