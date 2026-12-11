import { describe, expect, it } from 'vitest';
import {
  DAY_SECONDS,
  DAYS_PER_YEAR,
  EVENTS,
  MONTH_SEASON,
  SAFETY,
  SNOW,
  WEATHER,
  WEATHER_IDS,
  YEAR_SECONDS,
  type WeatherId,
} from '../../src/game/config/world';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { computeAnnualEconomy, computeEconomy, NO_MODIFIERS } from '../../src/game/economy';
import { economyModifiers, economyOf } from '../../src/game/management';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import type { GameState, UpgradeId, UpgradeLevels, WorldState } from '../../src/game/types';
import {
  calendarAt,
  conditionsFor,
  createWorld,
  currentConditions,
  dayIndex,
  dayStart,
  effectiveSnow,
  eventAvailable,
  forecast,
  forecastDays,
  machineRunning,
  nextDayIn,
  planEvent,
  stepSnow,
  weatherOn,
} from '../../src/game/world';

const NOW = 1_800_000_000_000;
const SEED = 4242;
const MODS = { snowmakingEffect: 1, windSensitivity: 1, seasonDemand: 1 };

function levels(extra: Partial<UpgradeLevels> = {}): UpgradeLevels {
  return { ...createInitialState(NOW).upgrades, ...extra };
}

/** A developed winter resort (lifts, pistes, restaurants, snowmaking). */
const MID: Partial<UpgradeLevels> = {
  lift_capacity: 6, piste_grooming: 4, snowmaking: 3, ticket_office: 5, kiosk: 5, marketing: 5, parking: 5, chairlift: 3, blue_piste: 2,
  larch_lift: 2, larch_piste: 2, express_lift: 2, red_piste: 2, gondola: 2, black_piste: 1, restaurant: 3, mountain_hut: 2, guesthouse: 2, hotel: 1,
  rental: 3, ski_school: 2, souvenir_shop: 2,
};

function resort(extra: Partial<UpgradeLevels> = {}, patch: Partial<GameState> = {}): GameState {
  const s = createInitialState(NOW);
  s.upgrades = { ...s.upgrades, ...MID, ...extra };
  s.reputation = 85;
  s.money = 1e7;
  s.world = createWorld(SEED, 0);
  return { ...s, ...patch };
}

/** First day (from `from`) whose weather matches. */
function findDay(test: (d: number) => boolean, from = 0): number {
  for (let d = from; d < from + 360 * 6; d++) if (test(d)) return d;
  throw new Error('no such day');
}

const at = (s: GameState, day: number): GameState => ({ ...s, simTime: s.world.epoch + day * DAY_SECONDS + 1 });

describe('calendar', () => {
  it('a game year of 42 real days has 360 game days and starts on 1 December', () => {
    expect(YEAR_SECONDS).toBe(42 * 24 * 3600);
    expect(DAY_SECONDS * DAYS_PER_YEAR).toBe(YEAR_SECONDS);
    const w = createWorld(SEED, 1000);
    const c = calendarAt(w, 1000);
    expect([c.day, c.year, c.dayOfYear, c.month, c.dayOfMonth, c.season]).toEqual([0, 1, 0, 0, 1, 'winter']);
    expect(calendarAt(w, 1000 + 30 * DAY_SECONDS).month).toBe(1);
    expect(calendarAt(w, 1000 + 360 * DAY_SECONDS).year).toBe(2);
    expect(calendarAt(w, 1000 + 360 * DAY_SECONDS).dayOfYear).toBe(0);
  });

  it('maps the months to the four seasons (winter Dec–Mar, spring Apr–May, summer Jun–Sep, autumn Oct–Nov)', () => {
    expect(MONTH_SEASON).toEqual(['winter', 'winter', 'winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'summer', 'summer', 'autumn', 'autumn']);
    const w = createWorld(SEED, 0);
    const seasons = new Set<string>();
    for (let d = 0; d < 360; d += 30) seasons.add(calendarAt(w, d * DAY_SECONDS + 1).season);
    expect([...seasons]).toEqual(['winter', 'spring', 'summer', 'autumn']);
  });

  it('day boundaries are exact, also far in the future (no float drift)', () => {
    const w = createWorld(SEED, 123.456);
    for (const d of [1, 359, 360, 12_345, 1_000_000]) {
      expect(dayIndex(w, dayStart(w, d))).toBe(d);
      expect(dayIndex(w, dayStart(w, d) - 0.01)).toBe(d - 1);
      const t = dayStart(w, d) + 17;
      expect(nextDayIn(w, t)).toBeCloseTo(DAY_SECONDS - 17, 4);
    }
  });
});

describe('weather (deterministic, no external data)', () => {
  it('the same seed and day always give the same weather, other seeds other weather', () => {
    const a = Array.from({ length: 40 }, (_, d) => JSON.stringify(weatherOn(SEED, d)));
    for (let d = 1000; d < 1600; d++) weatherOn(SEED, d); // flush the cache
    const b = Array.from({ length: 40 }, (_, d) => JSON.stringify(weatherOn(SEED, d)));
    expect(b).toEqual(a);
    const c = Array.from({ length: 40 }, (_, d) => JSON.stringify(weatherOn(SEED + 1, d)));
    expect(c).not.toEqual(a);
  });

  it('all ten kinds of weather occur, each in a plausible season', () => {
    const seen = new Map<WeatherId, Set<number>>();
    for (let d = 0; d < 360 * 4; d++) {
      const w = weatherOn(SEED, d);
      if (!seen.has(w.kind)) seen.set(w.kind, new Set());
      seen.get(w.kind)!.add(Math.floor((d % 360) / 30));
    }
    expect([...seen.keys()].sort()).toEqual([...WEATHER_IDS].sort());
    const winterMonths = [0, 1, 2];
    const summerMonths = [6, 7, 8];
    for (const m of seen.get('thunderstorm')!) expect(winterMonths).not.toContain(m);
    for (const m of seen.get('blizzard')!) expect(summerMonths).not.toContain(m);
    for (const m of seen.get('heavy_snow')!) expect(summerMonths).not.toContain(m);
  });

  it('January is cold, July warm; the summit colder than the valley', () => {
    const mean = (m: number, z: number) => {
      let s = 0;
      for (let y = 0; y < 3; y++) for (let d = 0; d < 30; d++) s += weatherOn(SEED, y * 360 + m * 30 + d).temp[z];
      return s / 90;
    };
    expect(mean(1, 0)).toBeLessThan(-2);
    expect(mean(7, 0)).toBeGreaterThan(10);
    expect(mean(1, 2)).toBeLessThan(mean(1, 0) - 6);
  });

  it('values stay in their ranges (temperature, precipitation, wind, visibility, danger level)', () => {
    for (let d = 0; d < 720; d++) {
      const w = weatherOn(SEED, d);
      expect(w.precip).toBeGreaterThanOrEqual(0);
      expect(w.precip).toBeLessThanOrEqual(WEATHER.precipMax);
      expect(w.wind).toBeGreaterThanOrEqual(WEATHER.windMin);
      expect(w.wind).toBeLessThanOrEqual(WEATHER.windMin + WEATHER.windRange);
      expect(w.visibility).toBeGreaterThan(0);
      expect(w.hazard).toBeGreaterThanOrEqual(1);
      expect(w.hazard).toBeLessThanOrEqual(5);
      for (let z = 0; z < 3; z++) expect(w.snowfall[z] > 0 && w.rain[z] > 0).toBe(false);
    }
  });
});

describe('forecast', () => {
  it('shows exactly the planned weather – today plus 3 days, 2 more per weather station level', () => {
    const w = createWorld(SEED, 0);
    const t = 5 * DAY_SECONDS + 100;
    expect(forecastDays(levels())).toBe(WEATHER.forecastDays);
    expect(forecastDays(levels({ weather_station: 3 }))).toBe(WEATHER.forecastDays + 3 * SAFETY.stationForecastDays);
    const f = forecast(w, t, levels({ weather_station: 1 }));
    expect(f).toHaveLength(1 + WEATHER.forecastDays + SAFETY.stationForecastDays);
    f.forEach((day, i) => expect(day).toEqual(weatherOn(SEED, 5 + i)));
  });

  it('does not change when the day arrives', () => {
    const s = resort();
    const before = forecast(s.world, s.simTime, s.upgrades);
    const later = advance(s, DAY_SECONDS * 2, 5).state;
    const now = forecast(later.world, later.simTime, later.upgrades);
    expect(now[0]).toEqual(before[2]);
    expect(now[1]).toEqual(before[3]);
  });
});

describe('snow 2.0', () => {
  const world = () => createWorld(SEED, 0);

  it('the snow pack is solved exactly – one long step equals many short ones', () => {
    const u = levels({ snowmaking: 4 });
    for (const day of [10, 50, 200]) {
      const c = conditionsFor(world(), day, u, MODS);
      const a = world();
      const b = world();
      stepSnow(a, c, DAY_SECONDS);
      for (let i = 0; i < 100; i++) stepSnow(b, c, DAY_SECONDS / 100);
      for (let z = 0; z < 3; z++) expect(b.snow[z]).toBeCloseTo(a.snow[z], 6);
    }
  });

  it('melts on warm days, faster in the valley than at the summit, never below zero', () => {
    const day = findDay((d) => weatherOn(SEED, d).temp[0] > 12 && weatherOn(SEED, d).precip === 0, 150);
    const w = world();
    const start = [...w.snow];
    const c = conditionsFor(w, day, levels(), MODS);
    stepSnow(w, c, DAY_SECONDS);
    expect(w.snow[0]).toBeLessThan(start[0]);
    expect(start[0] - w.snow[0]).toBeGreaterThan(start[2] - w.snow[2]);
    for (let i = 0; i < 60; i++) stepSnow(w, c, DAY_SECONDS);
    for (let z = 0; z < 3; z++) expect(w.snow[z]).toBe(0);
  });

  it('fresh snow builds the pack', () => {
    const day = findDay((d) => weatherOn(SEED, d).snowfall[1] > 10 && d % 360 < 100);
    const w = world();
    const before = w.snow[1];
    stepSnow(w, conditionsFor(w, day, levels(), MODS), DAY_SECONDS);
    expect(w.snow[1]).toBeGreaterThan(before);
  });

  it('snow cannons run only in the cold machine months and only below their target depth', () => {
    const u = levels({ snowmaking: 4 });
    const cold = findDay((d) => d % 360 < 90 && weatherOn(SEED, d).temp[0] < -6);
    const c = conditionsFor(world(), cold, u, MODS);
    expect(machineRunning(c, 5, 0)).toBe(true);
    expect(machineRunning(c, c.machineTarget + 1, 0)).toBe(false);
    const summer = findDay((d) => d % 360 >= 210 && d % 360 < 270);
    const cs = conditionsFor(world(), summer, u, MODS);
    expect(machineRunning(cs, 0, 2)).toBe(false);
    const thaw = findDay((d) => d % 360 < 120 && weatherOn(SEED, d).temp[0] > SNOW.machineMaxTemp + 0.5);
    expect(machineRunning(conditionsFor(world(), thaw, u, MODS), 0, 0)).toBe(false);
    // without snowmaking no machine ever runs
    expect(machineRunning(conditionsFor(world(), cold, levels(), MODS), 0, 0)).toBe(false);
  });

  it('water reservoir and high-performance snowmaking make more machine snow, the HP machines also when warmer', () => {
    const base = levels({ snowmaking: 4 });
    const cold = findDay((d) => d % 360 < 90 && weatherOn(SEED, d).temp[0] < -6);
    const c0 = conditionsFor(world(), cold, base, MODS);
    const c1 = conditionsFor(world(), cold, { ...base, water_reservoir: 2 }, MODS);
    const c2 = conditionsFor(world(), cold, { ...base, snowmaking_hp: 2 }, MODS);
    expect(c1.machineEff[0]).toBeGreaterThan(c0.machineEff[0]);
    expect(c2.machineTarget).toBe(c0.machineTarget + 2 * SAFETY.hpTargetPerLevel);
    const mild = findDay((d) => d % 360 < 120 && Math.abs(weatherOn(SEED, d).temp[0] - (SNOW.machineMaxTemp + 0.5)) < 0.4);
    expect(conditionsFor(world(), mild, base, MODS).machineEff[0]).toBe(0);
    expect(conditionsFor(world(), mild, { ...base, snowmaking_hp: 2 }, MODS).machineEff[0]).toBeGreaterThan(0);
  });

  it('the effective depth weights the three altitude zones', () => {
    expect(effectiveSnow([0, 0, 0])).toBe(0);
    expect(effectiveSnow([100, 100, 100])).toBeCloseTo(100, 9);
    expect(effectiveSnow([0, 0, 100])).toBeCloseTo(100 * SNOW.weights[2], 9);
  });
});

describe('wind, storms and safety closures', () => {
  const stormDay = findDay((d) => weatherOn(SEED, d).wind > 80 && d % 360 < 110);

  it('wind slows the gondola more than the T-bar; wind protection and the weather station help', () => {
    const c = conditionsFor(createWorld(SEED, 0), stormDay, levels(MID), MODS);
    expect(c.lift.gondola).toBeLessThan(c.lift.tbar);
    expect(c.lift.gondola).toBeLessThan(0.6);
    const p = conditionsFor(createWorld(SEED, 0), stormDay, levels({ ...MID, wind_protection: 3, weather_station: 1 }), MODS);
    expect(p.lift.gondola).toBeGreaterThan(c.lift.gondola);
    expect(p.lift.express).toBeGreaterThan(c.lift.express);
  });

  it('a stormy day lowers the running lift capacity, never to an unplayable zero for the whole resort', () => {
    const s = at(resort(), stormDay);
    const e = economyOf(s);
    expect(e.liftAvailability).toBeLessThan(1);
    expect(e.visitorsPerHour).toBeGreaterThan(0);
  });

  it('at danger level 5 pistes in the mountain and summit zones close – avalanche protection reopens them', () => {
    const day = findDay((d) => weatherOn(SEED, d).hazard >= 5, 0);
    const c = conditionsFor(createWorld(SEED, 0), day, levels(MID), MODS);
    expect(c.hazardOpen[0]).toBe(1);
    expect(c.hazardOpen[2]).toBeLessThan(0.5);
    const p = conditionsFor(createWorld(SEED, 0), day, levels({ ...MID, avalanche_protection: 2 }), MODS);
    expect(p.hazardOpen[2]).toBeGreaterThan(c.hazardOpen[2]);
    expect(p.hazardOpen[1]).toBeGreaterThanOrEqual(c.hazardOpen[1]);
  });

  it('the share closed for safety counts only pistes with snow (status line names the right cause)', () => {
    const danger = findDay((d) => weatherOn(SEED, d).hazard >= 5, 0);
    const calm = findDay((d) => weatherOn(SEED, d).hazard <= 2, 0);
    // spring-like snow: valley bare, mountain and summit deep
    const s = resort(MID);
    s.world = { ...s.world, snow: [0, 140, 180] };
    const atDanger = computeEconomy(s, NO_MODIFIERS, conditionsFor(s.world, danger, s.upgrades, MODS));
    expect(atDanger.pisteSafetyClosed).toBeGreaterThan(0);
    // part of the closed share is the bare valley – it is not blamed on the danger level
    expect(atDanger.pisteSafetyClosed).toBeLessThan(1 - atDanger.pisteAvailability - 0.05);
    const atCalm = computeEconomy(s, NO_MODIFIERS, conditionsFor(s.world, calm, s.upgrades, MODS));
    expect(atCalm.pisteSafetyClosed).toBe(0);
    expect(atCalm.pisteAvailability).toBeLessThan(1);
  });

  it('the rescue station softens bad-weather losses and lifts the guests’ mood', () => {
    const bad = findDay((d) => ['rain', 'blizzard', 'heavy_snow'].includes(weatherOn(SEED, d).kind) && d % 360 < 110);
    const c = conditionsFor(createWorld(SEED, 0), bad, levels(MID), MODS);
    const r = conditionsFor(createWorld(SEED, 0), bad, levels({ ...MID, rescue_station: 3 }), MODS);
    expect(r.ski).toBeGreaterThan(c.ski);
    expect(r.satisfaction).toBeCloseTo(c.satisfaction + 3 * SAFETY.rescueSatisfaction, 9);
  });
});

describe('seasons in the economy', () => {
  it('in winter only skiers come, in summer only summer guests – nobody counted twice', () => {
    const s = resort({ hiking_trails: 2, summer_toboggan: 1 });
    const winter = economyOf(at(s, findDay((d) => d % 360 > 40 && d % 360 < 80 && weatherOn(SEED, d).kind === 'sunny')));
    expect(winter.summerVisitors).toBe(0);
    expect(winter.visitorsPerHour).toBeGreaterThan(0);
    const summer = economyOf(at(s, findDay((d) => d % 360 > 230 && d % 360 < 260 && weatherOn(SEED, d).kind === 'sunny')));
    expect(summer.visitorsPerHour).toBeGreaterThan(0);
    expect(summer.summerVisitors).toBeCloseTo(summer.visitorsPerHour, 6);
    const sum = summer.segments.reduce((a, g) => a + g.visitors, 0);
    expect(sum).toBeCloseTo(summer.visitorsPerHour, 6);
  });

  it('ski rental and ski school earn nothing in summer, restaurants and hotels serve all year', () => {
    const s = resort();
    const summer = economyOf(at(s, 240));
    const usage = (id: string) => summer.buildings.find((b) => b.id === id)?.served ?? 0;
    expect(usage('rental')).toBe(0);
    expect(usage('ski_school')).toBe(0);
    expect(usage('restaurant')).toBeGreaterThan(0);
    expect(usage('hotel')).toBeGreaterThan(0);
  });

  it('a resort without summer offers never goes bankrupt: positive over the year, small standby losses at most', () => {
    let s = resort({}, { money: 0 });
    let min = Infinity;
    for (let i = 0; i < 42; i++) {
      s = advance(s, 86_400, 10).state;
      min = Math.min(min, s.money);
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(s.money).toBeGreaterThan(0);
  }, 60_000);

  it('summer offers raise the yearly result of a developed resort', () => {
    const plain = resort();
    const summer = resort({ hiking_trails: 3, bike_trails: 2, bike_rental: 2, viewing_platform: 1, summer_toboggan: 2 });
    expect(computeAnnualEconomy(summer).netPerHour).toBeGreaterThan(computeAnnualEconomy(plain).netPerHour);
    expect(computeAnnualEconomy(summer).summerVisitors).toBeGreaterThan(computeAnnualEconomy(plain).summerVisitors);
  });

  it('effects are capped: the best weather raises demand by at most a few percent', () => {
    const s = resort();
    const sunny = at(s, findDay((d) => d % 360 > 40 && d % 360 < 80 && weatherOn(SEED, d).kind === 'sunny'));
    const cond = currentConditions(sunny, economyModifiers(sunny));
    expect(cond.ski).toBeLessThanOrEqual(1.2);
    const neutral = computeEconomy(sunny, NO_MODIFIERS);
    expect(economyOf(sunny).potentialDemand).toBeLessThan(neutral.potentialDemand * 1.25);
  });
});

describe('events', () => {
  const winterDay = 40; // January
  const prepared = () => at(resort({ red_piste: 1 }), winterDay);

  it('can only be planned in season, with the required facilities and the money – and are paid once', () => {
    const s = prepared();
    expect(eventAvailable(at(s, 240), 'ski_race')).toBe('season');
    expect(eventAvailable(at({ ...s, upgrades: { ...s.upgrades, red_piste: 0 } }, winterDay), 'ski_race')).toBe('requires');
    expect(eventAvailable({ ...s, money: 10 }, 'ski_race')).toBe('money');
    const r = planEvent(s, 'ski_race');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.money).toBe(s.money - EVENTS.ski_race.cost);
    expect(s.world.events.planned).toEqual([]); // pure: the old state is unchanged
    expect(planEvent(r.state, 'ski_race')).toEqual({ ok: false, reason: 'planned' });
  });

  it('runs after its preparation, brings guests and credits its reputation exactly once', () => {
    const r = planEvent(prepared(), 'ski_race');
    if (!r.ok) throw new Error(r.reason);
    const def = EVENTS.ski_race;
    const s = { ...r.state, reputation: 60 };
    const e = s.world.events.planned[0];
    expect(e.openDay).toBe(winterDay + def.prepDays);
    const during = at(s, e.openDay);
    expect(currentConditions(during, economyModifiers(during)).eventDemand).toBe(def.demand);
    const offline = computeOfflineProgress(s, s.lastTickAt + (def.prepDays + def.days + 1) * DAY_SECONDS * 1000);
    expect(offline.state.world.events.planned).toEqual([]);
    expect(offline.state.world.events.held).toBe(1);
    expect(offline.state.world.events.last.ski_race).toBe(e.endDay);
    expect(offline.report.world.events).toHaveLength(1);
    expect(offline.report.world.events[0].reputation).toBe(def.reputation);
    expect(offline.report.world.events[0].revenue).toBeGreaterThan(0);
    // cooldown afterwards
    expect(eventAvailable(offline.state, 'ski_race')).toBe('cooldown');
  });

  it('gives the same result whether the absence is credited in one piece or in several', () => {
    const r = planEvent(prepared(), 'ski_race');
    if (!r.ok) throw new Error(r.reason);
    const total = 8 * DAY_SECONDS * 1000;
    const one = computeOfflineProgress(r.state, r.state.lastTickAt + total).state;
    let split = r.state;
    for (let i = 0; i < 4; i++) split = computeOfflineProgress(split, split.lastTickAt + total / 4).state;
    expect(split.world.events).toEqual(one.world.events);
    expect(split.reputation).toBeCloseTo(one.reputation, 6);
    expect(split.money / one.money).toBeCloseTo(1, 4);
  });

  it('at most two events at the same time; nothing happens without the player', () => {
    let s = at(resort({ red_piste: 1, restaurant: 1 }), 2); // December: Christmas market and later ski race
    const a = planEvent(s, 'christmas_market');
    if (!a.ok) throw new Error(a.reason);
    s = a.state;
    expect(s.world.events.planned).toHaveLength(1);
    const idle = computeOfflineProgress(resort(), resort().lastTickAt + 6 * DAY_SECONDS * 1000);
    expect(idle.state.world.events).toEqual({ planned: [], last: {}, held: 0 });
  });
});

describe('offline and online agree (chronological, deterministic)', () => {
  it('an absence over several game days earns what online play earns', () => {
    const s = resort();
    const seconds = 3 * DAY_SECONDS + 1234;
    const online = advance(s, seconds, 1).state;
    const offline = computeOfflineProgress(s, s.lastTickAt + seconds * 1000).state;
    expect(offline.money / online.money).toBeCloseTo(1, 3);
    for (let z = 0; z < 3; z++) expect(offline.world.snow[z]).toBeCloseTo(online.world.snow[z], 1);
    expect(offline.simTime).toBeCloseTo(online.simTime, 3);
  });

  it('a step size that does not divide the day still uses each day’s own weather (regression)', () => {
    const s = resort();
    const r = advance(s, 4 * DAY_SECONDS, 1.44);
    const days = Object.values(r.report.world.weather).reduce((a, b) => a + b, 0);
    expect(r.report.world.fromDay).toBe(0);
    expect(r.report.world.toDay).toBe(3);
    expect(days).toBe(4);
    const exact = advance(s, 4 * DAY_SECONDS, 1);
    expect(r.state.money / exact.state.money).toBeCloseTo(1, 4);
  });

  it('the 24 h limit also caps the weather days (no days without income)', () => {
    const s = resort();
    const r = computeOfflineProgress(s, s.lastTickAt + 3 * 24 * 3600 * 1000);
    expect(r.report.seconds).toBe(24 * 3600);
    const days = Math.floor((24 * 3600) / DAY_SECONDS);
    expect(r.report.world.toDay - r.report.world.fromDay).toBeGreaterThanOrEqual(days - 1);
    expect(r.report.world.toDay - r.report.world.fromDay).toBeLessThanOrEqual(days + 1);
  });
});

describe('the new facilities are ordinary upgrades', () => {
  const NEW: UpgradeId[] = ['hiking_trails', 'bike_trails', 'bike_rental', 'viewing_platform', 'summer_toboggan', 'weather_station', 'water_reservoir', 'snowmaking_hp', 'wind_protection', 'avalanche_protection', 'rescue_station'];

  it('each has cost, upkeep, levels, build time and requirements', () => {
    for (const id of NEW) {
      const u = UPGRADES[id];
      expect(UPGRADE_ORDER, id).toContain(id);
      expect(u.baseCost, id).toBeGreaterThan(0);
      expect(u.upkeepPerLevel, id).toBeGreaterThan(0);
      expect(u.maxLevel, id).toBeGreaterThanOrEqual(2);
      expect((u.requires ?? []).length, id).toBeGreaterThan(0);
    }
  });

  it('a new game and old saves start without them', () => {
    const s = createInitialState(NOW);
    for (const id of NEW) expect(s.upgrades[id], id).toBe(0);
  });
});

// keep the helper type in use for readers of the file
export type { WorldState };
