import { describe, expect, it } from 'vitest';
import { createInitialState, SAVE_VERSION } from '../../src/game/state';
import { purchaseUpgrade } from '../../src/game/upgrades';
import { MemoryStorage } from '../../src/game/save/storage';
import {
  clearSave,
  loadGame,
  parseSave,
  readSaveSessionId,
  SAVE_KEYS,
  saveGame,
  serializeSave,
} from '../../src/game/save/saveSystem';

const NOW = 1_700_000_000_000;
const META = { appVersion: '0.1.0', sessionId: 'test-session', savedAt: NOW };

function playedState() {
  const s = createInitialState(NOW);
  const r = purchaseUpgrade(s, 'lift_capacity');
  if (!r.ok) throw new Error('setup failed');
  return { ...r.state, money: 1234.5, reputation: 57 };
}

describe('save system', () => {
  it('round-trips a game state', () => {
    const s = playedState();
    const parsed = parseSave(serializeSave(s, META), NOW);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.state).toEqual(s);
  });

  it('returns empty for a fresh device', () => {
    expect(loadGame(new MemoryStorage(), NOW)).toEqual({ kind: 'empty' });
  });

  it('saves and restores via storage', () => {
    const storage = new MemoryStorage();
    const s = playedState();
    expect(saveGame(storage, s, META).ok).toBe(true);
    const loaded = loadGame(storage, NOW);
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') {
      expect(loaded.source).toBe('main');
      expect(loaded.state.money).toBe(1234.5);
      expect(loaded.state.upgrades.lift_capacity).toBe(1);
    }
  });

  it('keeps the previous save as backup and falls back to it when corrupt', () => {
    const storage = new MemoryStorage();
    const first = playedState();
    saveGame(storage, first, META);
    saveGame(storage, { ...first, money: 9999 }, META);
    expect(storage.getItem(SAVE_KEYS.backup)).not.toBeNull();

    storage.setItem(SAVE_KEYS.main, '{"format":"alpine-empire-save", broken');
    const loaded = loadGame(storage, NOW);
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') {
      expect(loaded.source).toBe('backup');
      expect(loaded.state.money).toBe(1234.5);
      expect(loaded.warning).toBeTruthy();
    }
    expect(storage.getItem(SAVE_KEYS.corrupt)).toContain('broken');
  });

  it('detects tampered data through the checksum', () => {
    const text = serializeSave(playedState(), META).replace('1234.5', '99999999');
    const parsed = parseSave(text, NOW);
    expect(parsed.ok).toBe(false);
  });

  it('rejects saves from a newer game version without destroying them', () => {
    const storage = new MemoryStorage();
    const future = JSON.stringify({ ...playedState(), version: SAVE_VERSION + 5 });
    storage.setItem(SAVE_KEYS.main, future);
    const loaded = loadGame(storage, NOW);
    expect(loaded.kind).toBe('error');
    if (loaded.kind === 'error') expect(loaded.tooNew).toBe(true);
    expect(storage.getItem(SAVE_KEYS.main)).toBe(future);
  });

  it('migrates a version 0 prototype save', () => {
    const legacy = JSON.stringify({ money: 777, levels: { lift_capacity: 3, unknown_thing: 4 }, lastTickAt: NOW - 1000 });
    const parsed = parseSave(legacy, NOW);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.migratedFrom).toBe(0);
      expect(parsed.state.version).toBe(SAVE_VERSION);
      expect(parsed.state.money).toBe(777);
      expect(parsed.state.upgrades.lift_capacity).toBe(3);
      expect(parsed.state.upgrades.marketing).toBe(0);
      expect(parsed.state.stats.totalVisitors).toBe(0);
    }
  });

  it('sanitizes out-of-range and broken values', () => {
    const s = playedState();
    const raw = { ...s, reputation: 500, snowDepth: -3, upgrades: { ...s.upgrades, lift_capacity: 999, parking: 'x' } };
    const parsed = parseSave(JSON.stringify(raw), NOW);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.reputation).toBe(100);
      expect(parsed.state.snowDepth).toBe(0);
      expect(parsed.state.upgrades.lift_capacity).toBe(10);
      expect(parsed.state.upgrades.parking).toBe(0);
    }
  });

  it('rejects garbage input', () => {
    for (const text of ['', 'null', '42', '"hi"', '{}', '{"money":"lots"}']) {
      expect(parseSave(text, NOW).ok, text).toBe(false);
    }
  });

  it('clears save and backup on reset', () => {
    const storage = new MemoryStorage();
    saveGame(storage, playedState(), META);
    saveGame(storage, playedState(), META);
    clearSave(storage);
    expect(loadGame(storage, NOW)).toEqual({ kind: 'empty' });
  });

  it('exposes the session id of a save for multi-tab detection', () => {
    expect(readSaveSessionId(serializeSave(playedState(), META))).toBe('test-session');
    expect(readSaveSessionId('garbage')).toBeNull();
    expect(readSaveSessionId(null)).toBeNull();
  });
});
