import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUTOPILOT_PERMISSION_IDS } from '../../src/game/config/staff';
import { DAY_SECONDS, SNOW } from '../../src/game/config/world';
import { economyOf } from '../../src/game/management';
import { computeOfflineProgress } from '../../src/game/offline';
import { loadGame, parseSave, SAVE_KEYS, saveGame, serializeSave } from '../../src/game/save/saveSystem';
import { MemoryStorage } from '../../src/game/save/storage';
import { SAVE_VERSION } from '../../src/game/state';
import type { UpgradeId } from '../../src/game/types';
import { calendarAt, calendarStartDay, effectiveSnow, seedFrom } from '../../src/game/world';

/**
 * Real saves written by the published 0.5.0-alpha (live site, Chromium,
 * scripts/capture-fixture-050.mjs): the real 0.4.0 save migrated by 0.5.0,
 * one extra lift employee hired and a kiosk level bought – localStorage
 * entry and export file.
 */
const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures', name), 'utf8');

const NEW_UPGRADES: UpgradeId[] = [
  'hiking_trails',
  'bike_trails',
  'bike_rental',
  'viewing_platform',
  'summer_toboggan',
  'weather_station',
  'water_reservoir',
  'snowmaking_hp',
  'wind_protection',
  'avalanche_protection',
  'rescue_station',
];

describe('migration of real 0.5.0-alpha saves (v5 → v6)', () => {
  for (const [label, text] of [
    ['localStorage entry', fixture('localstorage-save-0.5.0-alpha.json')],
    ['export file', fixture('export-0.5.0-alpha.json')],
  ] as const) {
    describe(label, () => {
      const original = JSON.parse(text);
      const now = original.savedAt + 1000;
      const load = () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        return parsed;
      };

      it('loads with money, levels, staff, autopilot, history and statistics unchanged', () => {
        expect(original.version).toBe(5);
        expect(original.appVersion).toBe('0.5.0-alpha');
        const parsed = load();
        expect(parsed.migratedFrom).toBe(5);
        const s = parsed.state;
        expect(s.version).toBe(SAVE_VERSION);
        for (const key of ['money', 'reputation', 'snowDepth', 'simTime', 'lastTickAt', 'createdAt'] as const) expect(s[key], key).toBe(original.state[key]);
        for (const [id, level] of Object.entries(original.state.upgrades)) expect(s.upgrades[id as UpgradeId], id).toBe(level);
        for (const id of NEW_UPGRADES) expect(s.upgrades[id], id).toBe(0);
        expect(s.pricing).toEqual(original.state.pricing);
        expect(s.construction).toEqual(original.state.construction);
        expect(s.milestones).toEqual(original.state.milestones);
        expect(s.stats).toEqual(original.state.stats);
        expect(s.management.staff).toEqual(original.state.management.staff);
        expect(s.management.staff.lift).toBe(1);
        expect(s.management.managers).toEqual(original.state.management.managers);
        expect(s.management.log).toEqual(original.state.management.log);
        // Phase 06 adds the revenue line «events» (0 for old saves); everything else is unchanged.
        expect(JSON.parse(JSON.stringify(s.history, (k, v) => (k === 'events' && v === 0 ? undefined : v)))).toEqual(original.state.history);
      });

      it('keeps the autopilot settings and adds the new permissions switched off', () => {
        const s = load().state;
        const before = original.state.management.autopilot;
        expect(s.management.autopilot.enabled).toBe(before.enabled);
        expect(s.management.autopilot.strategy).toBe(before.strategy);
        for (const p of AUTOPILOT_PERMISSION_IDS) {
          const old = before.permissions[p];
          expect(s.management.autopilot.permissions[p], p).toBe(old === undefined ? false : old);
        }
        for (const p of ['summer_offers', 'safety', 'events'] as const) expect(s.management.autopilot.permissions[p], p).toBe(false);
      });

      it('starts the calendar on a calm December day of the main season with the stored snow and no events', () => {
        const s = load().state;
        expect(s.world.seed).toBe(seedFrom(original.state.createdAt));
        const start = calendarStartDay(s.world.seed);
        expect(s.world.epoch).toBeCloseTo(s.simTime - start * DAY_SECONDS, 6);
        const cal = calendarAt(s.world, s.simTime);
        expect(cal.day).toBe(start);
        expect(cal.dayOfMonth).toBeGreaterThanOrEqual(16);
        expect(cal.month).toBe(0);
        expect(cal.season).toBe('winter');
        // the zones are spread like a new resort, scaled to the stored depth
        expect(effectiveSnow(s.world.snow)).toBeCloseTo(original.state.snowDepth, 6);
        expect(s.world.snow[0]).toBeLessThan(s.world.snow[1]);
        expect(s.world.snow[1]).toBeLessThan(s.world.snow[2]);
        expect(s.world.snow[0] / s.world.snow[2]).toBeCloseTo(SNOW.start[0] / SNOW.start[2], 9);
        expect(s.world.events).toEqual({ planned: [], last: {}, held: 0 });
      });

      it('earns in its first winter about what 0.5.0 paid (no loss from the update)', () => {
        const s = load().state;
        const net = economyOf(s).netPerHour;
        // the constant winter of 0.5.0 (economy without a world)
        const old = economyOf({ ...s, world: undefined as never }).netPerHour;
        expect(net).toBeGreaterThan(0.75 * old);
        expect(net).toBeLessThan(1.25 * old);
      });

      it('credits an absence after the update deterministically, with weather and without anomaly', () => {
        const s = load().state;
        const a = computeOfflineProgress(s, s.lastTickAt + 8 * 3600 * 1000);
        const b = computeOfflineProgress(s, s.lastTickAt + 8 * 3600 * 1000);
        expect(a.anomaly).toBe('none');
        expect(b.state).toEqual(a.state);
        expect(a.state.money).toBeGreaterThan(s.money);
        expect(a.report.world.fromDay).toBe(calendarStartDay(a.state.world.seed));
        expect(a.report.world.toDay).toBeGreaterThanOrEqual(2);
        expect(Object.values(a.report.world.weather).reduce((x, y) => x + y, 0)).toBe(a.report.world.toDay - a.report.world.fromDay + 1);
      });

      it('is written back as v6, keeps the 0.5.0 save as backup and reloads identically', () => {
        const storage = new MemoryStorage();
        storage.setItem(SAVE_KEYS.main, text);
        const first = loadGame(storage, now);
        expect(first.kind).toBe('loaded');
        if (first.kind !== 'loaded') return;
        expect(saveGame(storage, first.state, { appVersion: '0.6.0-alpha', sessionId: 'new', savedAt: now }).ok).toBe(true);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.backup)!).version).toBe(5);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.main)!).version).toBe(SAVE_VERSION);
        const second = loadGame(storage, now);
        expect(second.kind === 'loaded' && second.state).toEqual(first.state);
      });

      it('a re-export of the migrated save imports again', () => {
        const parsed = load();
        const reexport = serializeSave(parsed.state, { appVersion: '0.6.0-alpha', sessionId: 'x', savedAt: now });
        const again = parseSave(reexport, now);
        expect(again.ok && again.state).toEqual(parsed.state);
        expect(again.ok && again.migratedFrom).toBeNull();
      });
    });
  }
});
