import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUTOPILOT_PERMISSION_IDS } from '../../src/game/config/staff';
import { computeEconomy } from '../../src/game/economy';
import { economyModifiers, economyOf, payroll } from '../../src/game/management';
import { computeOfflineProgress } from '../../src/game/offline';
import { loadGame, parseSave, SAVE_KEYS, saveGame, serializeSave } from '../../src/game/save/saveSystem';
import { MemoryStorage } from '../../src/game/save/storage';
import { SAVE_VERSION } from '../../src/game/state';
import { NO_MODIFIERS } from '../../src/game/economy';
import type { UpgradeId } from '../../src/game/types';
import { currentConditions } from '../../src/game/world';

/**
 * Real saves written by the published 0.4.0-alpha (live site, Chromium,
 * scripts/capture-fixture-040.mjs): a 0.3.0 save migrated by 0.4.0, a restaurant under
 * construction and an extra upgrade – localStorage entry and export file.
 */
const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures', name), 'utf8');

describe('migration of real 0.4.0-alpha saves (v4 → v5)', () => {
  for (const [label, text] of [
    ['localStorage entry', fixture('localstorage-save-0.4.0-alpha.json')],
    ['export file', fixture('export-0.4.0-alpha.json')],
  ] as const) {
    describe(label, () => {
      const original = JSON.parse(text);
      const now = original.savedAt + 1000;

      it('loads with levels, projects, money, history, milestones and statistics unchanged', () => {
        expect(original.version).toBe(4);
        expect(original.appVersion).toBe('0.4.0-alpha');
        const parsed = parseSave(text, now);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.migratedFrom).toBe(4);
        const s = parsed.state;
        expect(s.version).toBe(SAVE_VERSION);
        for (const key of ['money', 'reputation', 'snowDepth', 'simTime', 'lastTickAt', 'createdAt'] as const) expect(s[key], key).toBe(original.state[key]);
        for (const [id, level] of Object.entries(original.state.upgrades)) expect(s.upgrades[id as UpgradeId], id).toBe(level);
        expect(s.pricing).toEqual(original.state.pricing);
        expect(s.construction).toEqual(original.state.construction);
        expect(s.construction.projects.map((p) => p.id)).toEqual(['restaurant']);
        expect(s.milestones).toEqual(original.state.milestones);
        // Phase 06 adds the revenue line «events» (0 for old saves); everything else is unchanged.
        expect(JSON.parse(JSON.stringify(s.history, (k, v) => (k === 'events' && v === 0 ? undefined : v)))).toEqual(original.state.history);
        expect(s.stats).toEqual(original.state.stats);
      });

      it('starts without extra staff, managers or automation – no new costs, same earnings', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const m = parsed.state.management;
        expect(payroll(m)).toBe(0);
        expect(Object.values(m.staff).every((n) => n === 0)).toBe(true);
        expect(Object.values(m.managers).every((n) => n === 0)).toBe(true);
        expect(m.autopilot.enabled).toBe(false);
        expect(m.autopilot.offline).toBe(false);
        for (const p of AUTOPILOT_PERMISSION_IDS) expect(m.autopilot.permissions[p], p).toBe(false);
        expect(m.log).toEqual([]);
        expect(economyModifiers(parsed.state)).toBe(NO_MODIFIERS);
        // No management effects: the same economy as without modifiers (on the game day's conditions, Phase 06).
        expect(economyOf(parsed.state)).toEqual(computeEconomy(parsed.state, NO_MODIFIERS, currentConditions(parsed.state, NO_MODIFIERS)));
      });

      it('finishes the running construction during an absence exactly once', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const later = computeOfflineProgress(parsed.state, parsed.state.lastTickAt + 2 * 3600 * 1000);
        expect(later.anomaly).toBe('none');
        expect(later.report.completed.map((c) => c.id)).toEqual(['restaurant']);
        expect(later.state.upgrades.restaurant).toBe(original.state.upgrades.restaurant + 1);
        expect(later.state.construction.projects).toEqual([]);
        expect(later.report.management.actionCount).toBe(0);
        const again = computeOfflineProgress(later.state, later.state.lastTickAt + 3600 * 1000);
        expect(again.report.completed).toEqual([]);
        expect(again.state.upgrades.restaurant).toBe(later.state.upgrades.restaurant);
      });

      it('is written back as v5, keeps the 0.4.0 save as backup and reloads identically', () => {
        const storage = new MemoryStorage();
        storage.setItem(SAVE_KEYS.main, text);
        const first = loadGame(storage, now);
        expect(first.kind).toBe('loaded');
        if (first.kind !== 'loaded') return;
        expect(saveGame(storage, first.state, { appVersion: '0.5.0-alpha', sessionId: 'new', savedAt: now }).ok).toBe(true);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.backup)!).version).toBe(4);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.main)!).version).toBe(SAVE_VERSION);
        const second = loadGame(storage, now);
        expect(second.kind === 'loaded' && second.state).toEqual(first.state);
      });

      it('a re-export of the migrated save imports again', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const reexport = serializeSave(parsed.state, { appVersion: '0.5.0-alpha', sessionId: 'x', savedAt: now });
        const again = parseSave(reexport, now);
        expect(again.ok && again.state).toEqual(parsed.state);
        expect(again.ok && again.migratedFrom).toBeNull();
      });
    });
  }
});
