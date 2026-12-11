import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/game/config/balance';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { buildSeconds, crewCount, plannedLevel, projectViews } from '../../src/game/construction';
import { computeEconomy } from '../../src/game/economy';
import { computeOfflineProgress } from '../../src/game/offline';
import { parseSave, serializeSave } from '../../src/game/save/saveSystem';
import { advance, emptyReport, stepMutable } from '../../src/game/simulation';
import { cloneState, createInitialState } from '../../src/game/state';
import type { GameState, UpgradeId, UpgradeLevels } from '../../src/game/types';
import { getUpgradeInfo, purchaseUpgrade } from '../../src/game/upgrades';

const NOW = 1_700_000_000_000;
const HOUR = 3600 * 1000;

function resort(levels: Partial<UpgradeLevels>, money = 1e9, extra: Partial<GameState> = {}): GameState {
  const s = createInitialState(NOW);
  return { ...s, money, reputation: 90, upgrades: { ...s.upgrades, ...levels }, stats: { ...s.stats, totalVisitors: 5e6 }, ...extra };
}

function buy(state: GameState, id: UpgradeId): GameState {
  const r = purchaseUpgrade(state, id);
  if (!r.ok) throw new Error(`${id}: ${r.reason}`);
  return r.state;
}

const CORE: Partial<UpgradeLevels> = { lift_capacity: 3, piste_grooming: 2, kiosk: 1, marketing: 1, chairlift: 1, blue_piste: 1 };
const ADVANCED: Partial<UpgradeLevels> = { ...CORE, larch_lift: 1, larch_piste: 1, express_lift: 1, red_piste: 1 };

describe('construction projects', () => {
  it('every facility and vehicle has a build time, classic upgrades stay instant', () => {
    for (const id of UPGRADE_ORDER) {
      const kind = UPGRADES[id].kind;
      if (kind === 'upgrade') expect(buildSeconds(id, 0), id).toBe(0);
      else expect(buildSeconds(id, 0), id).toBeGreaterThan(0);
    }
    // expansions take longer than the first construction
    expect(buildSeconds('gondola', 2)).toBeGreaterThan(buildSeconds('gondola', 0));
  });

  it('ordering pays once and creates a project; the level rises only on completion', () => {
    const s = resort(CORE);
    const ordered = buy(s, 'restaurant');
    expect(ordered.money).toBe(s.money - UPGRADES.restaurant.baseCost);
    expect(ordered.upgrades.restaurant).toBe(0);
    expect(ordered.construction.projects).toEqual([
      { id: 'restaurant', toLevel: 1, cost: UPGRADES.restaurant.baseCost, duration: buildSeconds('restaurant', 0), progress: 0 },
    ]);
    expect(getUpgradeInfo(ordered, 'restaurant').status).toBe('in_construction');
    // a second order for the same facility is refused – no double charge
    expect(purchaseUpgrade(ordered, 'restaurant')).toEqual({ ok: false, reason: 'in_construction' });
    const half = advance(ordered, buildSeconds('restaurant', 0) / 2, 1).state;
    expect(half.upgrades.restaurant).toBe(0);
    const done = advance(ordered, buildSeconds('restaurant', 0) + 2, 1);
    expect(done.state.upgrades.restaurant).toBe(1);
    expect(done.state.construction.projects).toEqual([]);
    expect(done.report.completed).toEqual([{ id: 'restaurant', level: 1, at: buildSeconds('restaurant', 0) }]);
    expect(getUpgradeInfo(done.state, 'restaurant').status).not.toBe('in_construction');
  });

  it('insufficient funds and locked sites are refused without changing anything', () => {
    const poor = resort(CORE, 100);
    expect(purchaseUpgrade(poor, 'restaurant')).toEqual({ ok: false, reason: 'insufficient_funds' });
    const early = resort({});
    expect(getUpgradeInfo(early, 'gondola').status).toBe('locked');
    expect(getUpgradeInfo(early, 'gondola').unmet.length).toBeGreaterThan(0);
    expect(purchaseUpgrade(early, 'gondola')).toEqual({ ok: false, reason: 'locked' });
  });

  it('a piste can be planned while its lift is still under construction', () => {
    const s = buy(resort(CORE), 'larch_lift');
    expect(plannedLevel(s, 'larch_lift')).toBe(1);
    expect(getUpgradeInfo(s, 'larch_piste').status).toBe('available');
  });

  it('only the crews work at the same time; further projects wait (geplant)', () => {
    let s = resort({ ...CORE, rental: 1, restaurant: 1 });
    for (const id of ['larch_lift', 'guesthouse', 'souvenir_shop'] as UpgradeId[]) s = buy(s, id);
    expect(crewCount(s)).toBe(BALANCE.construction.crews);
    const views = projectViews(s);
    expect(views.map((v) => v.status)).toEqual(['building', 'building', 'planned']);
    // the waiting project only starts when a crew is free
    expect(views[2].remaining).toBeGreaterThan(buildSeconds('souvenir_shop', 0));
    const later = advance(s, 60, 1).state;
    expect(later.construction.projects.find((p) => p.id === 'souvenir_shop')!.progress).toBe(0);
    // vehicles are delivered in parallel and need no crew
    const withVehicle = buy(later, 'snowmobile');
    expect(projectViews(withVehicle).find((v) => v.project.id === 'snowmobile')!.status).toBe('building');
  });

  it('the workshop (level 2) adds a crew', () => {
    expect(crewCount(resort({ workshop: 2 }))).toBe(BALANCE.construction.crews + 1);
  });

  it('multiple projects complete in order and each exactly once', () => {
    let s = resort({ ...CORE, rental: 1, restaurant: 1 });
    for (const id of ['souvenir_shop', 'ski_school', 'guesthouse', 'workshop'] as UpgradeId[]) s = buy(s, id);
    const total = 4 * 3600;
    const r = advance(s, total, 1);
    expect(r.report.completed.map((c) => c.id).sort()).toEqual(['guesthouse', 'ski_school', 'souvenir_shop', 'workshop']);
    for (const id of ['souvenir_shop', 'ski_school', 'guesthouse', 'workshop'] as UpgradeId[]) expect(r.state.upgrades[id]).toBe(1);
    // running the simulation further never completes anything twice
    const again = advance(r.state, 3600, 1);
    expect(again.report.completed).toEqual([]);
  });

  it('income from a new facility starts exactly at its completion time (step size independent)', () => {
    const s = buy(resort(CORE), 'restaurant');
    const t = buildSeconds('restaurant', 0);
    const fine = advance(s, t + 600, 1).state;
    const coarse = advance(s, t + 600, 997).state; // steps that do not hit the completion time
    expect(coarse.upgrades.restaurant).toBe(1);
    expect(Math.abs(coarse.money - fine.money) / Math.abs(fine.money)).toBeLessThan(1e-3);
    const report = emptyReport();
    const mutable = cloneState(s);
    stepMutable(mutable, t + 600, report);
    expect(report.completed[0].at).toBeCloseTo(t, 6);
  });
});

describe('construction offline', () => {
  it('a project finishes during an absence and earns only from its completion time', () => {
    const s = buy(resort(CORE), 'restaurant');
    const t = buildSeconds('restaurant', 0);
    const off = computeOfflineProgress(s, NOW + 2 * HOUR);
    expect(off.state.upgrades.restaurant).toBe(1);
    expect(off.report.completed).toHaveLength(1);
    const online = advance(s, 2 * 3600, 1).state;
    expect(Math.abs(off.state.money - online.money) / Math.abs(online.money)).toBeLessThan(0.01);
    // gastronomy revenue exists only for the time after completion
    const perHour = computeEconomy(off.state).revenue.find((r) => r.id === 'gastronomy')!.perHour;
    expect(off.report.revenueBy.gastronomy).toBeLessThan((perHour * (2 * 3600 - t)) / 3600 * 1.2);
    expect(off.report.revenueBy.gastronomy).toBeGreaterThan(0);
  });

  it('reloading never completes or credits a project twice', () => {
    const s = buy(resort(CORE), 'restaurant');
    const first = computeOfflineProgress(s, NOW + HOUR);
    const text = serializeSave(first.state, { appVersion: 'test', sessionId: 's', savedAt: NOW + HOUR });
    const parsed = parseSave(text, NOW + HOUR);
    if (!parsed.ok) throw new Error(parsed.error);
    const second = computeOfflineProgress(parsed.state, NOW + HOUR);
    expect(second.report.completed).toEqual([]);
    expect(second.state.upgrades.restaurant).toBe(1);
    expect(second.state.money).toBe(first.state.money);
  });

  it('a project still running is saved and continues after loading', () => {
    const s = buy(resort(ADVANCED), 'gondola');
    const mid = advance(s, 600, 1).state;
    const parsed = parseSave(serializeSave(mid, { appVersion: 'test', sessionId: 's', savedAt: NOW }), NOW);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.state.construction.projects).toEqual(mid.construction.projects);
    expect(parsed.state.construction.projects[0].progress).toBeCloseTo(600, 6);
  });

  it('crews keep working beyond the 24 h offline limit, income stops at the limit', () => {
    const s = buy(resort(ADVANCED), 'gondola');
    const duration = buildSeconds('gondola', 0);
    expect(duration).toBeLessThan(24 * 3600);
    // queue the gondola behind two long projects so it finishes after 24 h
    const busy: GameState = {
      ...s,
      construction: {
        projects: [
          { id: 'hotel', toLevel: 1, cost: 1, duration: 23 * 3600, progress: 0 },
          { id: 'panorama_restaurant', toLevel: 1, cost: 1, duration: 23 * 3600, progress: 0 },
          ...s.construction.projects,
        ],
      },
    };
    const away = computeOfflineProgress(busy, NOW + 48 * HOUR);
    expect(away.capped).toBe(true);
    expect(away.creditedSeconds).toBe(BALANCE.offline.maxSeconds);
    expect(away.state.upgrades.gondola).toBe(1);
    const gondola = away.report.completed.find((c) => c.id === 'gondola')!;
    expect(gondola.at).toBeGreaterThan(24 * 3600);
    expect(away.report.seconds).toBe(24 * 3600);
  });

  it('a clock set back grants neither income nor construction progress', () => {
    const s = buy(resort(CORE), 'restaurant');
    const back = computeOfflineProgress(s, NOW - HOUR);
    expect(back.anomaly).toBe('clock_backwards');
    expect(back.state.construction.projects[0].progress).toBe(0);
    expect(back.state.upgrades.restaurant).toBe(0);
  });
});

describe('vehicles', () => {
  it('need a free parking slot – the vehicle hall adds slots', () => {
    let s = resort({ ...CORE, groomer_compact: 1, snowmobile: 1 });
    expect(getUpgradeInfo(s, 'groomer_compact').status).toBe('no_slot');
    s = { ...s, upgrades: { ...s.upgrades, vehicle_hall: 1 } };
    expect(getUpgradeInfo(s, 'groomer_compact').status).toBe('available');
  });

  it('vehicles on order count against the slots (no overbooking)', () => {
    let s = resort({ ...CORE });
    s = buy(s, 'groomer_compact');
    s = buy(s, 'snowmobile');
    expect(getUpgradeInfo(s, 'groomer_compact').status).toBe('in_construction');
    expect(getUpgradeInfo(s, 'service_vehicle').status).not.toBe('available');
  });
});

describe('save robustness of projects', () => {
  it('drops broken, duplicate or impossible projects', () => {
    const s = resort(CORE);
    const broken = {
      ...s,
      construction: {
        projects: [
          { id: 'restaurant', toLevel: 1, cost: 3800, duration: 300, progress: 10 },
          { id: 'restaurant', toLevel: 1, cost: 3800, duration: 300, progress: 10 },
          { id: 'kiosk', toLevel: 2, cost: 1, duration: 60, progress: 0 },
          { id: 'hotel', toLevel: 3, cost: 1, duration: 60, progress: 0 },
          { id: 'nope', toLevel: 1, cost: 1, duration: 60, progress: 0 },
          { id: 'guesthouse', toLevel: 1, cost: 1, duration: 60, progress: 999 },
        ],
      },
    } as unknown as GameState;
    const parsed = parseSave(serializeSave(broken, { appVersion: 't', sessionId: 's', savedAt: NOW }), NOW);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.state.construction.projects.map((p) => p.id)).toEqual(['restaurant', 'guesthouse']);
    expect(parsed.state.construction.projects[1].progress).toBe(60);
  });
});
