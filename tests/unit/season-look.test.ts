import { describe, expect, it } from 'vitest';
import { loadSettings } from '../../src/app/settings';
import { DAY_SECONDS, MONTH_SEASON } from '../../src/game/config/world';
import { createInitialState } from '../../src/game/state';
import type { GameState } from '../../src/game/types';
import { calendarOfDay, calendarStartDay, createWorld, weatherOn, WINTER_LOOK, worldLook } from '../../src/game/world';
import { economyOf } from '../../src/game/management';
import { snowLineFor, type ZoneHeights } from '../../src/render/season';
import { seasonColors } from '../../src/ui/components/WeatherPanel';

const NOW = 1_800_000_000_000;
const SEED = 777;

function at(day: number, snow: [number, number, number] = [0, 0, 0], extra: Partial<GameState['upgrades']> = {}): GameState {
  const s = createInitialState(NOW);
  s.world = createWorld(SEED, 0);
  s.world.snow = snow;
  s.simTime = day * DAY_SECONDS + DAY_SECONDS / 2;
  s.upgrades = { ...s.upgrades, ...extra };
  return s;
}

function findDay(test: (day: number) => boolean, from = 0): number {
  for (let d = from; d < from + 720; d++) if (test(d)) return d;
  throw new Error('no such day');
}

describe('world look (visual snapshot of season and weather, Phase 06)', () => {
  it('follows the calendar season and month', () => {
    for (const day of [5, 50, 130, 200, 310]) {
      const look = worldLook(at(day));
      const cal = calendarOfDay(day);
      expect(look.season).toBe(cal.season);
      expect(look.month).toBe(cal.month);
      expect(look.season).toBe(MONTH_SEASON[cal.month]);
    }
  });

  it('shows exactly the simulated weather and snow pack', () => {
    const s = at(40, [12, 34, 56]);
    const look = worldLook(s);
    expect(look.kind).toBe(weatherOn(SEED, 40).kind);
    expect(look.snow).toEqual([12, 34, 56]);
  });

  it('precipitation is snow when it snows, rain when it rains, none on dry days', () => {
    const snowy = findDay((d) => weatherOn(SEED, d).snowfall[1] > 0);
    expect(worldLook(at(snowy)).precip).toBe('snow');
    const rainy = findDay((d) => {
      const w = weatherOn(SEED, d);
      return w.precip > 0 && w.snowfall[0] === 0 && w.snowfall[1] === 0;
    });
    expect(worldLook(at(rainy)).precip).toBe('rain');
    const dry = findDay((d) => weatherOn(SEED, d).precip === 0);
    const look = worldLook(at(dry));
    expect(look.precip).toBeNull();
    expect(look.intensity).toBe(0);
  });

  it('fog and storm days thicken the haze, sunny days have none', () => {
    const fog = findDay((d) => weatherOn(SEED, d).kind === 'fog');
    const sunny = findDay((d) => weatherOn(SEED, d).kind === 'sunny');
    expect(worldLook(at(fog)).fog).toBeGreaterThan(0.5);
    expect(worldLook(at(sunny)).fog).toBe(0);
  });

  it('autumn colours peak in October/November and are absent in winter and summer', () => {
    expect(worldLook(at(315)).autumn).toBe(1);
    expect(worldLook(at(300)).autumn).toBeGreaterThan(0.5);
    expect(worldLook(at(45)).autumn).toBe(0);
    expect(worldLook(at(220)).autumn).toBe(0);
  });

  it('cannons only spray when the simulation would run the machines', () => {
    const cold = findDay((d) => weatherOn(SEED, d).temp[1] < -6 && calendarOfDay(d).month >= 0 && calendarOfDay(d).month <= 2);
    expect(worldLook(at(cold, [0, 0, 0], { snowmaking: 3 })).machines).toBe(true);
    // without snowmaking there is nothing to spray
    expect(worldLook(at(cold, [0, 0, 0], { snowmaking: 0 })).machines).toBe(false);
    // in high summer the machines never run
    expect(worldLook(at(220, [0, 0, 0], { snowmaking: 5 })).machines).toBe(false);
  });

  it('the «always winter» look is a fixed snowy winter', () => {
    expect(WINTER_LOOK.season).toBe('winter');
    expect(Math.min(...WINTER_LOOK.snow)).toBeGreaterThan(20);
    expect(Object.isFrozen(WINTER_LOOK)).toBe(true);
  });

  it('computing the look never changes the game state', () => {
    const s = at(123, [5, 6, 7], { snowmaking: 2 });
    const before = JSON.stringify(s);
    worldLook(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('snow line of the 3D view', () => {
  const H: ZoneHeights = [10, 50, 90];
  it('deep snow everywhere: line below the valley', () => {
    expect(snowLineFor([60, 80, 100], H)).toBeLessThan(H[0]);
  });
  it('no snow at all: line above the summit', () => {
    expect(snowLineFor([0, 0, 0], H)).toBeGreaterThan(H[2]);
  });
  it('spring: valley bare, summit white → line between the zones', () => {
    const line = snowLineFor([0, 4, 60], H);
    expect(line).toBeGreaterThan(H[1]);
    expect(line).toBeLessThan(H[2]);
  });
  it('rises monotonically while the snow melts from below', () => {
    const lines = [
      [60, 60, 60],
      [8, 60, 60],
      [0, 20, 60],
      [0, 6, 60],
      [0, 0, 20],
      [0, 0, 0],
    ].map((s) => snowLineFor(s, H));
    for (let i = 1; i < lines.length; i++) expect(lines[i]).toBeGreaterThanOrEqual(lines[i - 1]);
  });
});

describe('2D season colours', () => {
  it('snow-white in winter, meadow in summer, golden in autumn', () => {
    const winter = seasonColors(WINTER_LOOK);
    expect(winter.slope).toBe('#eef4fa');
    expect(winter.piste).toBe('#ffffff');
    const summer = seasonColors({ snow: [0, 0, 0], autumn: 0 });
    expect(summer.slope).not.toBe(winter.slope);
    expect(summer.roof).not.toBe(winter.roof);
    const autumn = seasonColors({ snow: [0, 0, 0], autumn: 1 });
    expect(autumn.slope).not.toBe(summer.slope);
  });
});

describe('settings: season look preference', () => {
  const store = (value: unknown) => ({ getItem: () => JSON.stringify(value), setItem: () => {}, removeItem: () => {} });
  it('defaults to automatic seasons, also for settings of older versions', () => {
    expect(loadSettings(store({ quality: 'low', render3d: true })).seasonLook).toBe('auto');
  });
  it('keeps «always winter» and rejects unknown values', () => {
    expect(loadSettings(store({ seasonLook: 'winter' })).seasonLook).toBe('winter');
    expect(loadSettings(store({ seasonLook: 'summer' })).seasonLook).toBe('auto');
  });
});

describe('calendar start (Phase 06)', () => {
  it('a new resort starts on a calm day of the main season (16–30 December)', () => {
    for (let i = 0; i < 40; i++) {
      const s = createInitialState(NOW + i * 7919);
      const cal = calendarOfDay(Math.floor((s.simTime - s.world.epoch) / DAY_SECONDS));
      expect(cal.month).toBe(0);
      expect(cal.dayOfMonth).toBeGreaterThanOrEqual(16);
    }
  });
  it('the start day is deterministic and – where possible – not a storm day', () => {
    for (let seed = 1; seed < 60; seed++) {
      const d = calendarStartDay(seed);
      expect(calendarStartDay(seed)).toBe(d);
      if (d > 15) expect(['blizzard', 'heavy_snow', 'rain', 'thunderstorm', 'fog', 'wind']).not.toContain(weatherOn(seed, d).kind);
    }
  });
  it('a fresh game is lift-bound like before Phase 06 (the T-bar is the first bottleneck)', () => {
    let lift = 0;
    for (let i = 0; i < 40; i++) if (economyOf(createInitialState(NOW + i * 7919)).bottleneck === 'lift') lift++;
    expect(lift).toBeGreaterThanOrEqual(36);
  });
});
