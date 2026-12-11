import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 30_000 });
import { AUTOPILOT, AUTOPILOT_PERMISSION_IDS, MANAGER_IDS, type AutopilotPermissionId, type AutopilotStrategyId, type ManagerId } from '../../src/game/config/staff';
import { UPGRADES } from '../../src/game/config/upgrades';
import { withPriceFactor } from '../../src/game/analysis';
import {
  autopilotActive,
  autopilotBudget,
  decideInvestment,
  decisionInterval,
  idleStretch,
  normalizeAutopilot,
  permissionFor,
  runAutopilot,
  withAutopilotSettings,
} from '../../src/game/autopilot';
import { emptyManagement, emptyManagementReport, economyOf, setMaintenancePlan, steadyEconomyOf } from '../../src/game/management';
import { describeLogEntry } from '../../src/game/managementText';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import { UPGRADE_IDS, type AutopilotSettings, type GameState, type ManagementLogEntry, type UpgradeId } from '../../src/game/types';
import { purchaseUpgrade } from '../../src/game/upgrades';

const NOW = 1_800_000_000_000;
const HOUR = 3600;
const H_MS = HOUR * 1000;

const MID: Partial<Record<UpgradeId, number>> = {
  lift_capacity: 5, piste_grooming: 3, snowmaking: 2, kiosk: 3, marketing: 3, parking: 3, chairlift: 2, blue_piste: 2,
  restaurant: 2, rental: 2, workshop: 1, guesthouse: 1, larch_lift: 1, larch_piste: 1,
};

const ALL = Object.fromEntries(AUTOPILOT_PERMISSION_IDS.map((p) => [p, true])) as Record<AutopilotPermissionId, boolean>;
const NONE = Object.fromEntries(AUTOPILOT_PERMISSION_IDS.map((p) => [p, false])) as Record<AutopilotPermissionId, boolean>;

function resort(money = 300_000, managers: readonly ManagerId[] = MANAGER_IDS): GameState {
  const s = createInitialState(NOW);
  for (const [id, l] of Object.entries(MID)) s.upgrades[id as UpgradeId] = l as number;
  s.reputation = 65;
  s.stats.totalVisitors = 80_000;
  s.stats.upgradesBought = 40;
  s.stats.totalRevenue = 2e6;
  s.money = money;
  for (const id of managers) s.management.managers[id] = 1;
  return s;
}

function pilot(s: GameState, patch: Partial<AutopilotSettings> = {}): GameState {
  return withAutopilotSettings(s, { enabled: true, offline: true, strategy: 'balanced', permissions: ALL, dailyLimit: 1_000_000, ...patch });
}

const offline = (s: GameState, hours: number) => computeOfflineProgress(s, s.lastTickAt + hours * H_MS);
const investments = (log: ManagementLogEntry[]) => log.filter((e) => e.cost > 0);

describe('defaults and settings', () => {
  it('is off for new games, investments are not allowed, settings are validated', () => {
    const m = emptyManagement();
    expect(m.autopilot.enabled).toBe(false);
    expect(m.autopilot.offline).toBe(false);
    for (const p of AUTOPILOT_PERMISSION_IDS) expect(m.autopilot.permissions[p], p).toBe(false);
    const bad = normalizeAutopilot({ enabled: 'yes', strategy: 'gamble', reserveHours: -5, maxShare: 1, dailyLimit: 1e99, permissions: { pricing: 1, lifts: true } }, m.autopilot);
    expect(bad.enabled).toBe(false);
    expect(bad.strategy).toBe(m.autopilot.strategy);
    expect(bad.reserveHours).toBe(AUTOPILOT.defaults.reserveHours);
    expect(bad.maxShare).toBe(AUTOPILOT.defaults.maxShare);
    expect(bad.maxShare).toBeLessThan(1);
    expect(bad.dailyLimit).toBe(AUTOPILOT.defaults.dailyLimit);
    expect(bad.permissions.pricing).toBe(false);
    expect(bad.permissions.lifts).toBe(true);
  });

  it('needs a CEO; offline only when allowed separately', () => {
    const noCeo = pilot(resort(300_000, ['lift_manager']));
    expect(autopilotActive(noCeo, 'online')).toBe(false);
    expect(offline(noCeo, 24).report.management.actionCount).toBe(0);
    const s = pilot(resort(), { offline: false });
    expect(autopilotActive(s, 'online')).toBe(true);
    expect(autopilotActive(s, 'offline')).toBe(false);
    const r = offline(s, 24);
    expect(r.report.management.actionCount).toBe(0);
    expect(r.state.management.log).toEqual([]);
  });

  it('decides faster with an experienced CEO', () => {
    const s = resort();
    const one = decisionInterval(s);
    s.management.managers.ceo = 3;
    expect(decisionInterval(s)).toBeLessThan(one);
  });
});

describe('investments', () => {
  it('invests on its own when permitted and the resort earns more afterwards', () => {
    const s = pilot(resort());
    const r = offline(s, 24);
    expect(r.report.management.actionCount).toBeGreaterThan(5);
    expect(r.report.management.invested).toBeGreaterThan(0);
    expect(economyOf(r.state).netPerHour).toBeGreaterThan(economyOf(s).netPerHour);
    // every automatic decision is explained
    for (const a of r.state.management.log) {
      const d = describeLogEntry(a);
      expect(d.title.length, JSON.stringify(a)).toBeGreaterThan(5);
      expect(d.reason.length, JSON.stringify(a)).toBeGreaterThan(5);
      expect(d.reason).not.toMatch(/undefined|NaN|Infinity/);
    }
  });

  it('buys nothing without permissions (basic operation keeps running)', () => {
    const s = pilot(resort(), { permissions: NONE });
    const r = offline(s, 24);
    expect(r.report.management.actionCount).toBe(0);
    expect(r.state.money).toBeGreaterThan(s.money);
  });

  it('never uses a permission that is switched off – online or offline', () => {
    /** Permission an action needed at the time it was taken. */
    const used = (a: ManagementLogEntry): AutopilotPermissionId | null => {
      switch (a.action) {
        case 'hire':
          return 'hire_staff';
        case 'training':
          return 'train_staff';
        case 'price':
          return 'pricing';
        case 'plan':
          return 'maintenance';
        case 'upgrade': {
          const levels = { ...createInitialState(NOW).upgrades, [a.target]: a.amount - 1 };
          return permissionFor(levels, a.target as UpgradeId);
        }
        default:
          return null;
      }
    };
    for (const off of AUTOPILOT_PERMISSION_IDS) {
      const s = pilot(resort(), { permissions: { ...ALL, [off]: false } });
      for (const [mode, st] of [['offline', offline(s, 24).state], ['online', advance(s, 2 * HOUR, 1, 'online').state]] as const) {
        expect(st.management.log.length, `${off} ${mode}`).toBeGreaterThan(0);
        for (const a of st.management.log) expect(used(a), `${off} ${mode}: ${a.action} ${a.target}`).not.toBe(off);
      }
    }
  });

  it('acts only in departments with a manager; new facilities also need the Bauleiter', () => {
    const s = pilot(resort(300_000, ['ceo', 'lift_manager']));
    const r = offline(s, 24);
    for (const a of r.state.management.log) {
      if (a.action === 'upgrade') expect(['lift_capacity', 'chairlift', 'larch_lift', 'express_lift', 'gondola', 'ticket_office', 'tbar']).toContain(a.target);
      if (a.action === 'upgrade') expect(r.state.upgrades[a.target as UpgradeId] > 1 || UPGRADES[a.target as UpgradeId].kind === 'upgrade', a.target).toBe(true);
      if (a.action === 'hire') expect(a.target).toBe('lift');
      expect(a.action).not.toBe('price');
      expect(a.action).not.toBe('plan');
    }
  });

  it('never spends the reserve, at most its share of the rest, and respects the daily limit', () => {
    for (const settings of [
      { reserveHours: 8, maxShare: 0.25, dailyLimit: 100_000 },
      { reserveHours: 2, maxShare: 0.75, dailyLimit: 1_000_000, minBalance: 100_000 },
      { reserveHours: 0, maxShare: 0.5, dailyLimit: 10_000, maxInvestment: 10_000 },
    ] satisfies Partial<AutopilotSettings>[]) {
      let s = pilot(resort(150_000), settings);
      const spentPerDay = new Map<number, number>();
      for (let i = 0; i < 4 * 48; i++) {
        const before = autopilotBudget(s);
        const moneyBefore = s.money;
        const r = emptyManagementReport();
        const entry = decideInvestment(s, r, false);
        if (entry) {
          expect(entry.cost, JSON.stringify(settings)).toBeLessThanOrEqual(before.budget + 1e-6);
          expect(entry.cost).toBeLessThanOrEqual(before.available * s.management.autopilot.maxShare + 1e-6);
          if (settings.maxInvestment) expect(entry.cost).toBeLessThanOrEqual(settings.maxInvestment);
          expect(s.money).toBeGreaterThanOrEqual(before.reserve - 1e-6);
          expect(s.money).toBeCloseTo(moneyBefore - entry.cost, 6);
          const day = Math.floor(s.simTime / 86_400);
          spentPerDay.set(day, (spentPerDay.get(day) ?? 0) + entry.cost);
        }
        s = advance(s, 30 * 60, 60).state; // no autopilot here: decisions only through decideInvestment
      }
      for (const [, spent] of spentPerDay) expect(spent).toBeLessThanOrEqual(settings.dailyLimit + 1e-6);
      expect(spentPerDay.size).toBeGreaterThan(0);
    }
  });

  it('buys nothing when the money is below the reserve', () => {
    const s = pilot(resort(1_000), { minBalance: 10_000 });
    expect(autopilotBudget(s).budget).toBe(0);
    expect(decideInvestment(s, null, false)).toBeNull();
    expect(s.money).toBe(1_000);
  });

  it('never orders the same project twice and never more than the construction crews can take', () => {
    const s = pilot(resort(5_000_000));
    const r = offline(s, 24);
    const orders = investments(r.state.management.log).filter((a) => a.action === 'upgrade');
    const seen = new Set<string>();
    for (const a of orders) {
      const key = `${a.target}:${a.amount}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    for (const id of UPGRADE_IDS) expect(r.state.upgrades[id], id).toBeLessThanOrEqual(UPGRADES[id].maxLevel);
  });

  it('stops buying when nothing pays off: a fully built, fully staffed resort keeps its money', () => {
    const s = resort(1e9);
    for (const id of UPGRADE_IDS) s.upgrades[id] = UPGRADES[id].maxLevel;
    s.reputation = 95;
    for (const id of MANAGER_IDS) s.management.managers[id] = 3;
    const p = pilot(s, { dailyLimit: 1_000_000_000, maxInvestment: 0 });
    let st = p;
    let actions = 0;
    for (let day = 0; day < 6; day++) {
      const r = offline(st, 24);
      actions = r.report.management.actionCount;
      st = r.state;
    }
    // after a few days the useful investments are done; the loop settles
    expect(actions).toBeLessThan(10);
    expect(st.money).toBeGreaterThan(p.money);
  });

  it('idle capital: a longer payback is accepted only when the money would otherwise lie idle (bounded)', () => {
    const { ratio, maxStretch } = AUTOPILOT.idleCapital;
    expect(idleStretch(0, 1000)).toBe(1);
    expect(idleStretch(ratio * 1000, 1000)).toBe(1);
    expect(idleStretch(4 * ratio * 1000, 1000)).toBeCloseTo(4);
    expect(idleStretch(1e12, 1000)).toBe(maxStretch);
    // A fully built resort whose last kiosk level pays back in ≈ 140 h
    // (the profit strategy alone accepts 120 h): only with plenty of idle
    // money does the autopilot buy it.
    const developed = (money: number) => {
      const s = resort(money);
      for (const id of UPGRADE_IDS) s.upgrades[id] = UPGRADES[id].maxLevel;
      s.upgrades.kiosk = UPGRADES.kiosk.maxLevel - 1;
      s.reputation = 95;
      return pilot(s, { strategy: 'profit', dailyLimit: 1_000_000_000, permissions: { ...NONE, upgrade_existing: true } });
    };
    const poor = developed(40_000_000);
    const rich = developed(400_000_000);
    const a = offline(poor, 6);
    const b = offline(rich, 6);
    expect(a.state.upgrades.kiosk).toBe(poor.upgrades.kiosk);
    expect(b.state.upgrades.kiosk).toBe(UPGRADES.kiosk.maxLevel);
    // still never the reserve, never more than the share per investment
    for (const e of investments(b.state.management.log)) expect(e.cost).toBeLessThanOrEqual(0.5 * rich.money);
  });
});

describe('strategies', () => {
  const run = (strategy: AutopilotStrategyId) => offline(pilot(resort(), { strategy }), 24);

  it('each strategy reaches its own goal better than the others', () => {
    const r = Object.fromEntries((['growth', 'profit', 'satisfaction', 'balanced'] as const).map((k) => [k, run(k)]));
    // Phase 06: the goals are long-term (over the year), today's weather would only add noise.
    const eco = (k: string) => steadyEconomyOf(r[k].state);
    for (const other of ['growth', 'profit', 'satisfaction', 'balanced']) {
      expect(eco('growth').visitorsPerHour, other).toBeGreaterThanOrEqual(eco(other).visitorsPerHour);
      // profit = what was really earned during the absence (operating result)
      expect(r.profit.report.net, other).toBeGreaterThanOrEqual(r[other].report.net);
      expect(eco('satisfaction').satisfaction, other).toBeGreaterThanOrEqual(eco(other).satisfaction);
    }
    for (const k of Object.keys(r)) expect(r[k].report.management.actionCount, k).toBeGreaterThan(0);
    // different strategies take different decisions
    const signature = (k: string) => r[k].state.management.log.map((a) => `${a.action}:${a.target}`).join(',');
    expect(new Set(Object.keys(r).map(signature)).size).toBeGreaterThan(1);
  });

  it('a strategy change applies to the next decision', () => {
    const s = pilot(resort(), { strategy: 'profit' });
    const a = offline(s, 6).state;
    const changed = withAutopilotSettings(a, { strategy: 'growth' });
    const b = offline(changed, 6);
    for (const e of b.report.management.actions) expect(e.strategy).toBe('growth');
  });
});

describe('chronology and determinism', () => {
  it('the same absence always gives the same result', () => {
    const s = pilot(resort());
    const a = offline(s, 24);
    const b = offline(s, 24);
    expect(b.state).toEqual(a.state);
    expect(b.report).toEqual(a.report);
  });

  it('decides only with money earned up to the decision', () => {
    const s = pilot(resort(0), { reserveHours: 0 });
    const r = offline(s, 12);
    const first = investments(r.state.management.log)[0];
    expect(first).toBeDefined();
    // a run without autopilot up to that moment shows the money available then
    const plain = advance({ ...s, management: { ...s.management, autopilot: { ...s.management.autopilot, enabled: false } } }, first.t - s.simTime, 1).state;
    expect(first.cost).toBeLessThanOrEqual(plain.money * s.management.autopilot.maxShare + 1);
  });

  it('a reload does not repeat a decision and a second calculation adds nothing', () => {
    const s = pilot(resort());
    const r = offline(s, 24);
    const again = computeOfflineProgress(r.state, r.state.lastTickAt);
    expect(again.report.management.actionCount).toBe(0);
    expect(again.state.management.log).toEqual(r.state.management.log);
    expect(again.state.money).toBe(r.state.money);
  });

  it('two short absences decide at the same times as one long absence', () => {
    const s = pilot(resort());
    const whole = offline(s, 12);
    const firstHalf = offline(s, 6);
    const second = offline(firstHalf.state, 6);
    const times = (log: ManagementLogEntry[]) => log.map((e) => Math.round(e.t * 1000) / 1000);
    expect(times(second.state.management.log).slice(0, 5)).toEqual(times(whole.state.management.log).slice(0, 5));
    // same decisions; money differs only by the step size of the numeric integration
    expect(Math.abs(second.state.money - whole.state.money) / whole.state.money).toBeLessThan(0.02);
  });

  it('respects the 24 h offline limit', () => {
    const s = pilot(resort());
    const day = offline(s, 24);
    const week = offline(s, 24 * 7);
    expect(week.capped).toBe(true);
    expect(week.report.management.actionCount).toBe(day.report.management.actionCount);
  });

  it('switching it off stops all decisions immediately', () => {
    const s = pilot(resort());
    const a = offline(s, 6).state;
    const off = withAutopilotSettings(a, { enabled: false });
    const b = offline(off, 12);
    expect(b.report.management.actionCount).toBe(0);
    expect(b.state.management.log).toEqual(a.management.log);
  });
});

describe('operations and manual priority', () => {
  it('moves the price in small steps and leaves a manual price alone for 24 h', () => {
    const s = pilot(resort(0), { permissions: { ...NONE, pricing: true } });
    const r = offline(s, 24);
    const prices = r.state.management.log.filter((e) => e.action === 'price');
    for (let i = 1; i < prices.length; i++) expect(Math.abs(prices[i].amount - prices[i - 1].amount)).toBeLessThanOrEqual(0.05 + 1e-9);
    const manual = withPriceFactor(pilot(resort(0), { permissions: { ...NONE, pricing: true } }), 0.8);
    const held = offline(manual, 20);
    expect(held.state.pricing.ticketFactor).toBe(0.8);
    expect(held.state.management.log.filter((e) => e.action === 'price')).toEqual([]);
  });

  it('a manual maintenance plan is kept for 24 h', () => {
    const s = pilot(resort(0), { permissions: { ...NONE, maintenance: true } });
    const manual = setMaintenancePlan(s, 'basic');
    if (!manual.ok) throw new Error(manual.reason);
    const r = offline(manual.state, 20);
    expect(r.state.management.maintenance.plan).toBe('basic');
  });

  it('runAutopilot does nothing before its time', () => {
    const s = pilot(resort());
    runAutopilot(s, null, 'online');
    const after = s.management.log.length;
    runAutopilot(s, null, 'online');
    expect(s.management.log.length).toBe(after);
  });
});

describe('log and report', () => {
  it('log and report are bounded while all actions are counted', () => {
    const s = pilot(resort(5_000_000), { dailyLimit: 1_000_000_000 });
    s.management.managers.ceo = 3;
    const r = offline(s, 24);
    expect(r.state.management.log.length).toBeLessThanOrEqual(AUTOPILOT.logSize);
    expect(r.report.management.actions.length).toBeLessThanOrEqual(AUTOPILOT.reportActions);
    expect(r.report.management.actionCount).toBeGreaterThanOrEqual(r.report.management.actions.length);
    const invested = r.report.management.invested;
    // operating result and investments are separate
    expect(r.state.money).toBeCloseTo(s.money + r.report.net - invested, 0);
  });

  it('a purchase during the absence is in the report with its reason', () => {
    const s = pilot(resort());
    const r = offline(s, 2);
    expect(r.report.management.actions.length).toBeGreaterThan(0);
    for (const a of r.report.management.actions) expect(a.offline).toBe(true);
  });

  it('the autopilot works online with the same rules', () => {
    const s = pilot(resort());
    const online = advance(s, 2 * HOUR, 1, 'online').state;
    expect(online.management.log.length).toBeGreaterThan(0);
    for (const a of online.management.log) expect(a.offline).toBe(false);
    const bought = purchaseUpgrade(online, 'lift_capacity');
    expect(bought.ok || bought.reason !== 'unknown_upgrade').toBe(true);
  });
});
