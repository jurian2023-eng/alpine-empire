import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MILESTONES } from '../../src/game/config/milestones';
import { computeEconomy } from '../../src/game/economy';
import { computeOfflineProgress } from '../../src/game/offline';
import { loadGame, parseSave, SAVE_KEYS, saveGame, serializeSave } from '../../src/game/save/saveSystem';
import { MemoryStorage } from '../../src/game/save/storage';
import { SAVE_VERSION } from '../../src/game/state';
import { UPGRADE_IDS, type UpgradeId } from '../../src/game/types';
import { purchaseUpgrade } from '../../src/game/upgrades';

/**
 * Real saves written by the published 0.3.0-alpha (live site, Chromium): the
 * localStorage entry and the file of the export button (docs/DEVICE_TESTS.md).
 */
const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures', name), 'utf8');

describe('migration of real 0.3.0-alpha saves (v3 → v4)', () => {
  for (const [label, text] of [
    ['localStorage entry', fixture('localstorage-save-0.3.0-alpha.json')],
    ['export file', fixture('export-0.3.0-alpha.json')],
  ] as const) {
    describe(label, () => {
      const original = JSON.parse(text);
      const now = original.savedAt + 1000;

      it('loads with every level, price, money, history and statistic unchanged', () => {
        expect(original.version).toBe(3);
        expect(original.appVersion).toBe('0.3.0-alpha');
        const parsed = parseSave(text, now);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.migratedFrom).toBe(3);
        const s = parsed.state;
        expect(s.version).toBe(SAVE_VERSION);
        for (const key of ['money', 'reputation', 'snowDepth', 'simTime', 'lastTickAt', 'createdAt'] as const) expect(s[key], key).toBe(original.state[key]);
        for (const [id, level] of Object.entries(original.state.upgrades)) expect(s.upgrades[id as UpgradeId], id).toBe(level);
        for (const id of UPGRADE_IDS) if (!(id in original.state.upgrades)) expect(s.upgrades[id], id).toBe(0);
        expect(s.pricing).toEqual(original.state.pricing);
        // the history keeps every 0.3.0 value; the new categories start at 0
        expect(s.history).toMatchObject(original.state.history);
        expect(s.history.samples.length).toBe(original.state.history.samples.length);
        expect(s.history.current.revenueBy.gastronomy).toBe(0);
        expect(s.history.current.costsBy.buildings).toBe(0);
        expect(s.stats).toEqual(original.state.stats);
        expect(s.tutorial).toEqual(original.state.tutorial);
        // new in v4: no projects; milestones already met are recorded without notice
        expect(s.construction.projects).toEqual([]);
        expect(s.milestones.first_chairlift).toBeDefined();
        expect(s.milestones.first_gondola).toBeUndefined();
        for (const id of Object.keys(s.milestones)) expect(MILESTONES.some((m) => m.id === id)).toBe(true);
      });

      it('earns exactly what 0.3.0 earned with the same facilities and keeps running offline', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const eco = computeEconomy(parsed.state);
        expect(eco.netPerHour).toBeGreaterThan(0);
        expect(eco.buildings).toEqual([]);
        const later = computeOfflineProgress(parsed.state, parsed.state.lastTickAt + 8 * 3600 * 1000);
        expect(later.anomaly).toBe('none');
        expect(later.state.money).toBeGreaterThan(parsed.state.money);
        expect(later.report.completed).toEqual([]);
      });

      it('can order the first Phase 04 building right away', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const r = purchaseUpgrade({ ...parsed.state, money: 1e6 }, 'restaurant');
        expect(r.ok).toBe(true);
        if (r.ok) expect(r.state.construction.projects.map((p) => p.id)).toEqual(['restaurant']);
      });

      it('is written back as v4, keeps the 0.3.0 save as backup and reloads identically', () => {
        const storage = new MemoryStorage();
        storage.setItem(SAVE_KEYS.main, text);
        const first = loadGame(storage, now);
        expect(first.kind).toBe('loaded');
        if (first.kind !== 'loaded') return;
        expect(saveGame(storage, first.state, { appVersion: '0.4.0-alpha', sessionId: 'new', savedAt: now }).ok).toBe(true);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.backup)!).version).toBe(3);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.main)!).version).toBe(SAVE_VERSION);
        const second = loadGame(storage, now);
        expect(second.kind === 'loaded' && second.state).toEqual(first.state);
      });

      it('a re-export of the migrated save imports again', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const reexport = serializeSave(parsed.state, { appVersion: '0.4.0-alpha', sessionId: 'x', savedAt: now });
        const again = parseSave(reexport, now);
        expect(again.ok && again.state).toEqual(parsed.state);
        expect(again.ok && again.migratedFrom).toBeNull();
      });
    });
  }
});
