import { describe, expect, it } from 'vitest';
import { emptyUpgrades, createInitialState, SAVE_VERSION } from '../../src/game/state';
import { calendarStartDay, dayIndex, effectiveSnow } from '../../src/game/world';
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
    const raw = { ...s, reputation: 500, snowDepth: -3, upgrades: { ...s.upgrades, lift_capacity: 999, parking: 'x' }, world: { ...s.world, snow: [-3, 'x', 5000] } };
    const parsed = parseSave(JSON.stringify(raw), NOW);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.reputation).toBe(100);
      // Phase 06: the depth follows the snow zones (valley, mountain, summit), each sanitized.
      expect(parsed.state.world.snow[0]).toBe(0);
      expect(parsed.state.world.snow[1]).toBe(0); // broken zone → spread of the (clamped) stored depth 0
      expect(parsed.state.world.snow[2]).toBe(1000);
      expect(parsed.state.snowDepth).toBeCloseTo(effectiveSnow(parsed.state.world.snow), 9);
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

describe('Phase 01 save compatibility (v1 → v3)', () => {
  // Exactly the envelope format Phase 01 (v0.1.0) wrote to localStorage.
  const phase01State = {
    version: 1,
    createdAt: NOW - 3 * 86_400_000,
    lastTickAt: NOW - 60_000,
    simTime: 12_345,
    money: 48_765.25,
    reputation: 71.5,
    snowDepth: 63.2,
    upgrades: { lift_capacity: 5, piste_grooming: 3, snowmaking: 2, ticket_office: 4, kiosk: 2, marketing: 2, parking: 1 },
    stats: { totalVisitors: 9876.5, totalRevenue: 400_000, totalCosts: 120_000, upgradesBought: 19, onlineSeconds: 7200, offlineSeconds: 3600 },
    tutorial: { introSeen: true, firstUpgradeDone: true },
  };
  // checksum as computed by Phase 01 (same FNV-1a over the state JSON)
  const envelopeText = () => {
    const stateJson = JSON.stringify(phase01State);
    let hash = 0x811c9dc5;
    for (let i = 0; i < stateJson.length; i++) {
      hash ^= stateJson.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return JSON.stringify({
      format: 'alpine-empire-save',
      version: 1,
      appVersion: '0.1.0',
      savedAt: NOW - 60_000,
      sessionId: 's-old',
      checksum: (hash >>> 0).toString(16).padStart(8, '0'),
      state: phase01State,
    });
  };

  it('loads a Phase 01 save with all progress and the new facilities unbuilt', () => {
    expect(SAVE_VERSION).toBe(6);
    const parsed = parseSave(envelopeText(), NOW);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.migratedFrom).toBe(1);
    const s = parsed.state;
    expect(s.version).toBe(6);
    // Phase 06: the calendar starts on the first calm day from 16 December, summer and safety unbuilt.
    expect(dayIndex(s.world, phase01State.simTime)).toBe(calendarStartDay(s.world.seed));
    expect(s.world.events.planned).toEqual([]);
    expect(s.upgrades.hiking_trails + s.upgrades.weather_station).toBe(0);
    // Phase 05: no additional staff, no managers, autopilot off.
    expect(Object.values(s.management.staff).every((n) => n === 0)).toBe(true);
    expect(Object.values(s.management.managers).every((n) => n === 0)).toBe(true);
    expect(s.management.autopilot.enabled).toBe(false);
    expect(s.money).toBe(phase01State.money);
    expect(s.reputation).toBe(phase01State.reputation);
    expect(s.simTime).toBe(phase01State.simTime);
    expect(s.lastTickAt).toBe(phase01State.lastTickAt);
    expect(s.stats).toEqual(phase01State.stats);
    expect(s.upgrades).toEqual({ ...emptyUpgrades(), ...phase01State.upgrades, chairlift: 0, blue_piste: 0 });
  });

  it('a migrated save is written back as the current version and reloads unchanged', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEYS.main, envelopeText());
    const first = loadGame(storage, NOW);
    expect(first.kind).toBe('loaded');
    if (first.kind !== 'loaded') return;
    expect(saveGame(storage, first.state, META).ok).toBe(true);
    // the Phase 01 save becomes the backup, the new main save is current
    expect(JSON.parse(storage.getItem(SAVE_KEYS.backup) ?? '{}').version).toBe(1);
    expect(JSON.parse(storage.getItem(SAVE_KEYS.main) ?? '{}').version).toBe(SAVE_VERSION);
    const second = loadGame(storage, NOW);
    expect(second.kind === 'loaded' && second.state).toEqual(first.state);
  });

  it('rejects saves from a newer game version instead of corrupting them', () => {
    const parsed = parseSave(JSON.stringify({ ...phase01State, version: SAVE_VERSION + 1 }), NOW);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.tooNew).toBe(true);
  });
});
