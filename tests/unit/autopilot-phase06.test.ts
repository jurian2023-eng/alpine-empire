import { describe, expect, it, vi } from 'vitest';
import { AUTOPILOT, AUTOPILOT_PERMISSION_IDS, MANAGER_IDS, type AutopilotPermissionId, type AutopilotStrategyId } from '../../src/game/config/staff';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { DAY_SECONDS } from '../../src/game/config/world';
import { normalizeAutopilot, openLevels, permissionFor, quietSeasonAhead, withAutopilotSettings } from '../../src/game/autopilot';
import { emptyManagement } from '../../src/game/management';
import { computeOfflineProgress } from '../../src/game/offline';
import { createInitialState } from '../../src/game/state';
import type { GameState, UpgradeId } from '../../src/game/types';
import { createWorld } from '../../src/game/world';

vi.setConfig({ testTimeout: 60_000 });

const NOW = 1_800_000_000_000;
const H_MS = 3600 * 1000;
const NEW_PERMISSIONS = ['summer_offers', 'safety', 'events'] as const;
const OLD_PERMISSIONS = AUTOPILOT_PERMISSION_IDS.filter((p) => !(NEW_PERMISSIONS as readonly string[]).includes(p));
const SUMMER_IDS = UPGRADE_ORDER.filter((id) => UPGRADES[id].group === 'summer');
const SAFETY_IDS = UPGRADE_ORDER.filter((id) => UPGRADES[id].group === 'safety');
const NEW_IDS = [...SUMMER_IDS, ...SAFETY_IDS];

const perms = (on: readonly AutopilotPermissionId[]) =>
  Object.fromEntries(AUTOPILOT_PERMISSION_IDS.map((p) => [p, on.includes(p)])) as Record<AutopilotPermissionId, boolean>;

/** The resort of a 0.5.0 player: everything of 0.5.0 built, the Phase 06 facilities not yet. */
function developed(money = 3e9): GameState {
  const s = createInitialState(NOW);
  for (const id of UPGRADE_ORDER) s.upgrades[id] = NEW_IDS.includes(id) ? 0 : UPGRADES[id].maxLevel;
  for (const id of MANAGER_IDS) s.management.managers[id] = 1;
  s.reputation = 95;
  s.money = money;
  s.world = createWorld(77, 0);
  return s;
}

function pilot(s: GameState, strategy: AutopilotStrategyId, on: readonly AutopilotPermissionId[]): GameState {
  return withAutopilotSettings(s, { enabled: true, offline: true, strategy, permissions: perms(on), dailyLimit: 1_000_000_000, reserveHours: 2 });
}

/** Offline in 24 h pieces (the real cap) until nothing is left to do or `days` passed. */
function away(s: GameState, days: number): GameState {
  for (let i = 0; i < days; i++) {
    s = computeOfflineProgress(s, s.lastTickAt + 24 * H_MS).state;
    if (openLevels(s.upgrades) === 0 && s.construction.projects.length === 0) break;
  }
  return s;
}

describe('autopilot 2.0 – permissions', () => {
  it('the three new permissions are off for new games', () => {
    const m = emptyManagement();
    for (const p of NEW_PERMISSIONS) expect(m.autopilot.permissions[p], p).toBe(false);
  });

  it('an old save with every 0.5.0 permission switched on does not get the new ones (no silent widening)', () => {
    const old = { enabled: true, offline: true, strategy: 'growth', permissions: Object.fromEntries(OLD_PERMISSIONS.map((p) => [p, true])) };
    const n = normalizeAutopilot(old, emptyManagement().autopilot);
    for (const p of OLD_PERMISSIONS) expect(n.permissions[p], p).toBe(true);
    for (const p of NEW_PERMISSIONS) expect(n.permissions[p], p).toBe(false);
    expect(n.strategy).toBe('growth');
  });

  it('summer offers and safety facilities need their own permission – for every level', () => {
    const s = developed();
    for (const id of SUMMER_IDS) {
      expect(permissionFor(s.upgrades, id), id).toBe('summer_offers');
      expect(permissionFor({ ...s.upgrades, [id]: 1 }, id), id).toBe('summer_offers');
    }
    for (const id of SAFETY_IDS) expect(permissionFor({ ...s.upgrades, [id]: 1 }, id), id).toBe('safety');
  });

  it('with only the 0.5.0 permissions the autopilot never buys a Phase 06 facility or plans an event', () => {
    const s = away(pilot(developed(), 'growth', OLD_PERMISSIONS), 2);
    for (const id of NEW_IDS) expect(s.upgrades[id], id).toBe(0);
    expect(s.management.log.some((e) => e.action === 'event')).toBe(false);
    expect(s.world.events.held + s.world.events.planned.length).toBe(0);
  });
});

describe('strategy «Vollständiger Gebietsausbau»', () => {
  it('reaches every approved level automatically, stays solvent and keeps its reserve', () => {
    const start = pilot(developed(), 'full_build', AUTOPILOT_PERMISSION_IDS);
    expect(openLevels(start.upgrades)).toBeGreaterThan(0);
    const s = away(start, 8);
    expect(openLevels(s.upgrades)).toBe(0);
    for (const id of UPGRADE_ORDER) expect(s.upgrades[id], id).toBe(UPGRADES[id].maxLevel);
    expect(s.money).toBeGreaterThan(0);
    expect(s.management.log.filter((e) => e.reason === 'full_build').length).toBeGreaterThan(0);
  });

  it('respects the permissions: without «Sicherheit» the safety facilities stay unbuilt', () => {
    const on = AUTOPILOT_PERMISSION_IDS.filter((p) => p !== 'safety');
    const s = away(pilot(developed(), 'full_build', on), 8);
    for (const id of SAFETY_IDS) expect(s.upgrades[id], id).toBe(0);
    for (const id of SUMMER_IDS) expect(s.upgrades[id], id).toBe(UPGRADES[id].maxLevel);
  });

  it('respects the reserve: with little money it does not spend below it', () => {
    const s0 = pilot(developed(200_000), 'full_build', AUTOPILOT_PERMISSION_IDS);
    const r = computeOfflineProgress(s0, s0.lastTickAt + 2 * H_MS);
    for (const e of r.report.management.actions) if (e.cost > 0) expect(e.cost).toBeLessThanOrEqual(s0.money + r.report.net);
    expect(r.state.money).toBeGreaterThanOrEqual(0);
  });

  it('builds more than the profit strategy, which skips long paybacks', () => {
    const a = away(pilot(developed(4e8), 'full_build', AUTOPILOT_PERMISSION_IDS), 1);
    const b = away(pilot(developed(4e8), 'profit', AUTOPILOT_PERMISSION_IDS), 1);
    expect(openLevels(a.upgrades)).toBeLessThan(openLevels(b.upgrades));
  });

  it('the four strategies of 0.5.0 still exist with their own targets', () => {
    for (const id of ['growth', 'profit', 'satisfaction', 'balanced'] as const) expect(AUTOPILOT.strategies[id]).toBeDefined();
    expect(AUTOPILOT.strategies.full_build.name).toBe('Vollständiger Gebietsausbau');
  });
});

describe('autopilot 2.0 – seasons and events', () => {
  it('knows the quiet seasons ahead (late spring, October–November)', () => {
    const at = (day: number) => ({ ...developed(), simTime: day * DAY_SECONDS + 1 });
    expect(quietSeasonAhead(at(40))).toBe(false);
    expect(quietSeasonAhead(at(225))).toBe(false);
    expect(quietSeasonAhead(at(300))).toBe(true);
  });

  it('plans events only with the permission «Veranstaltungen» and a marketing lead', () => {
    const base = { ...developed(5e7) };
    base.simTime = 35 * DAY_SECONDS; // January: ski race season
    base.world = createWorld(77, 0);
    // (the log keeps only the latest entries – the world's event record counts)
    const count = (s: GameState) => s.world.events.held + s.world.events.planned.length;
    const without = away(pilot(base, 'balanced', OLD_PERMISSIONS), 1);
    expect(count(without)).toBe(0);
    const withPerm = away(pilot(base, 'balanced', [...OLD_PERMISSIONS, 'events']), 1);
    expect(count(withPerm)).toBeGreaterThan(0);
    expect(withPerm.world.events.planned.every((e) => e.auto)).toBe(true);
    const first = computeOfflineProgress(pilot(base, 'balanced', [...OLD_PERMISSIONS, 'events']), base.lastTickAt + H_MS);
    const planned = first.report.management.actions.filter((e) => e.action === 'event');
    expect(planned.length).toBe(1);
    expect(planned[0].cost).toBeGreaterThan(0);
    const noLead = { ...base, management: { ...base.management, managers: { ...base.management.managers, marketing_lead: 0 } } };
    expect(count(away(pilot(noLead, 'balanced', [...OLD_PERMISSIONS, 'events']), 1))).toBe(0);
  });
});

export type { UpgradeId };
