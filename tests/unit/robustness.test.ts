import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeEconomy } from '../../src/game/economy';
import { loadGame, QUOTA_MESSAGE, SAVE_KEYS, saveGame } from '../../src/game/save/saveSystem';
import { MemoryStorage } from '../../src/game/save/storage';
import { createInitialState } from '../../src/game/state';

/** Storage with a byte budget that throws like browsers do when it is full. */
class TinyStorage extends MemoryStorage {
  constructor(private budget: number) {
    super();
  }
  private used(except?: string): number {
    let n = 0;
    for (const key of [SAVE_KEYS.main, SAVE_KEYS.backup]) if (key !== except) n += (this.getItem(key) ?? '').length;
    return n;
  }
  override setItem(key: string, value: string): void {
    if (this.used(key) + value.length > this.budget) {
      const err = new Error('The quota has been exceeded.');
      err.name = 'QuotaExceededError';
      throw err;
    }
    super.setItem(key, value);
  }
}

const meta = (savedAt: number) => ({ appVersion: 'test', sessionId: 's1', savedAt });

describe('storage limits', () => {
  it('sacrifices the backup when the storage is full and keeps the current progress', () => {
    const state = createInitialState(1000);
    const size = JSON.stringify(state).length;
    const storage = new TinyStorage(Math.round(size * 1.6)); // room for one save, not two
    expect(saveGame(storage, state, meta(1000)).ok).toBe(true);
    const richer = { ...state, money: 99_999 };
    const result = saveGame(storage, richer, meta(2000));
    expect(result).toMatchObject({ ok: true, droppedBackup: true });
    const loaded = loadGame(storage, 2000);
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') expect(loaded.state.money).toBe(99_999);
  });

  it('reports a clear German message when nothing fits', () => {
    const storage = new TinyStorage(10);
    const result = saveGame(storage, createInitialState(1000), meta(1000));
    expect(result).toEqual({ ok: false, error: QUOTA_MESSAGE, quota: true });
  });

  it('reports other storage errors without crashing', () => {
    const storage = new MemoryStorage();
    storage.setItem = () => {
      throw new Error('SecurityError: blocked');
    };
    const result = saveGame(storage, createInitialState(1000), meta(1000));
    expect(result.ok).toBe(false);
  });
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? sources(full) : full.endsWith('.ts') ? [full] : [];
  });
}

describe('architecture rules', () => {
  it('game logic stays pure: no DOM, React, Three.js or visual clock in src/game', () => {
    for (const file of sources('src/game')) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/from ['"](react|three|react-dom)/);
      expect(text, file).not.toMatch(/timeOfDay|\/render\/|\/ui\//);
      // the storage adapter may touch window.localStorage behind a typeof guard
      if (!file.endsWith('storage.ts')) expect(text, file).not.toMatch(/\b(document|window)\./);
    }
  });

  it('the economy has no notion of time of day (night never interrupts income)', () => {
    // the economy only sees levels, reputation, snow and simulation time – never the wall clock
    const day = createInitialState(Date.UTC(2026, 0, 10, 11, 0));
    const night = createInitialState(Date.UTC(2026, 0, 10, 23, 0));
    expect(computeEconomy(night).netPerHour).toBe(computeEconomy(day).netPerHour);
  });
});
