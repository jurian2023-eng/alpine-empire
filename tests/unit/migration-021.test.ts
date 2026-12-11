import { UPGRADE_IDS, type UpgradeId } from '../../src/game/types';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeEconomy } from '../../src/game/economy';
import { computeOfflineProgress } from '../../src/game/offline';
import { loadGame, parseSave, SAVE_KEYS, saveGame, serializeSave } from '../../src/game/save/saveSystem';
import { MemoryStorage } from '../../src/game/save/storage';
import { SAVE_VERSION } from '../../src/game/state';

/**
 * Real saves written by the published 0.2.1-alpha (see docs/DEVICE_TESTS.md):
 * the localStorage entry and the file of the export button.
 */
const fixture = (name: string) => readFileSync(resolve(__dirname, '../fixtures', name), 'utf8');
const LOCAL = fixture('localstorage-save-0.2.1-alpha.json');
const EXPORT = fixture('export-0.2.1-alpha.json');

describe('migration of real 0.2.1-alpha saves (v2 → current)', () => {
  for (const [label, text] of [
    ['localStorage entry', LOCAL],
    ['export file', EXPORT],
  ] as const) {
    describe(label, () => {
      const original = JSON.parse(text);
      const now = original.savedAt + 1000;

      it('loads with every level, money, reputation and statistic unchanged', () => {
        expect(original.version).toBe(2);
        expect(original.appVersion).toBe('0.2.1-alpha');
        const parsed = parseSave(text, now);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.migratedFrom).toBe(2);
        const s = parsed.state;
        expect(s.version).toBe(SAVE_VERSION);
        expect(s.money).toBe(original.state.money);
        expect(s.reputation).toBe(original.state.reputation);
        expect(s.snowDepth).toBe(original.state.snowDepth);
        expect(s.simTime).toBe(original.state.simTime);
        expect(s.lastTickAt).toBe(original.state.lastTickAt);
        expect(s.createdAt).toBe(original.state.createdAt);
        // every 0.2.1 level is kept; Phase 04 facilities start unbuilt
        for (const [id, level] of Object.entries(original.state.upgrades)) expect(s.upgrades[id as UpgradeId], id).toBe(level);
        for (const id of UPGRADE_IDS) if (!(id in original.state.upgrades)) expect(s.upgrades[id], id).toBe(0);
        expect(s.construction.projects).toEqual([]);
        expect(s.stats).toEqual(original.state.stats);
        expect(s.tutorial).toEqual(original.state.tutorial);
        // new in v3: price at the reference price, empty history
        expect(s.pricing.ticketFactor).toBe(1);
        expect(s.history.samples).toEqual([]);
        expect(s.history.days).toEqual([]);
      });

      it('runs: positive income, sensible guests, offline progress without anomalies', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const eco = computeEconomy(parsed.state);
        expect(eco.netPerHour).toBeGreaterThan(0);
        expect(eco.visitorsPerHour).toBeGreaterThan(0);
        const later = computeOfflineProgress(parsed.state, parsed.state.lastTickAt + 8 * 3600 * 1000);
        expect(later.anomaly).toBe('none');
        expect(later.state.money).toBeGreaterThan(parsed.state.money);
        expect(later.state.history.samples.length).toBe(32);
      });

      it('is written back in the current format, keeps the old save as backup and reloads identically', () => {
        const storage = new MemoryStorage();
        storage.setItem(SAVE_KEYS.main, text);
        const first = loadGame(storage, now);
        expect(first.kind).toBe('loaded');
        if (first.kind !== 'loaded') return;
        expect(saveGame(storage, first.state, { appVersion: '0.3.0-alpha', sessionId: 'new', savedAt: now }).ok).toBe(true);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.backup)!).version).toBe(2);
        expect(JSON.parse(storage.getItem(SAVE_KEYS.main)!).version).toBe(SAVE_VERSION);
        const second = loadGame(storage, now);
        expect(second.kind === 'loaded' && second.state).toEqual(first.state);
      });

      it('a re-export of the migrated save imports again', () => {
        const parsed = parseSave(text, now);
        if (!parsed.ok) throw new Error(parsed.error);
        const reexport = serializeSave(parsed.state, { appVersion: '0.3.0-alpha', sessionId: 'x', savedAt: now });
        const again = parseSave(reexport, now);
        expect(again.ok && again.state).toEqual(parsed.state);
        expect(again.ok && again.migratedFrom).toBeNull();
      });
    });
  }
});
