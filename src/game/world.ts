/**
 * Phase 06 – living world: calendar, deterministic weather, snow zones,
 * daily conditions and events. Pure functions only (no DOM, no clocks).
 *
 * Performance: everything that changes only from day to day – weather,
 * season, lift and demand factors, snow rates – is computed once per game
 * day (`conditionsFor`, cached on the day and the relevant levels). The
 * simulation splits its steps at day boundaries, so a day's values apply
 * exactly to that day, online and offline alike.
 */
import {
  CALENDAR_START,
  COLD_ENERGY,
  DAY_SECONDS,
  DAYS_PER_MONTH,
  DAYS_PER_YEAR,
  EVENTS,
  EVENT_IDS,
  HAZARD,
  SAFETY,
  LIFT_WIND,
  MAX_EVENTS,
  MONTH_SEASON,
  SKI_INTEREST,
  SNOW,
  SUMMER,
  SUMMER_INTEREST,
  SUMMER_LIFTS,
  WEATHER,
  WEATHER_KINDS,
  WIND_LIMITS,
  type EventId,
  type SeasonId,
  type WeatherId,
} from './config/world';
import type { GameState, LiftId, PlannedEvent, UpgradeLevels, WorldReport, WorldState } from './types';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// ------------------------------------------------------------------ hashing

/** Deterministic hash → [0, 1) of a seed and two integers (mulberry-style). */
export function hash01(seed: number, a: number, b: number): number {
  let h = (seed ^ Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1]: cosine interpolation between hashed lattice points. */
function smoothNoise(seed: number, channel: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const t = (1 - Math.cos(Math.PI * f)) / 2;
  return hash01(seed, channel, i) * (1 - t) + hash01(seed, channel, i + 1) * t;
}

/** Seed of a new world from the creation time (deterministic for a save). */
export function seedFrom(value: number): number {
  return Math.floor(hash01(0x5eed, Math.floor(value / 1000), Math.floor(value % 1000)) * 4294967296) >>> 0;
}

// ------------------------------------------------------------------ calendar

export interface CalendarInfo {
  /** Game day since the calendar start (0 = 1 December, year 1). */
  day: number;
  year: number;
  /** 0 … 359, 0 = 1 December. */
  dayOfYear: number;
  /** 0 … 11, 0 = December. */
  month: number;
  /** 1 … 30 */
  dayOfMonth: number;
  season: SeasonId;
  /** Simulated seconds until the next game day starts. */
  secondsToNextDay: number;
}

export function dayIndex(world: WorldState, simTime: number): number {
  return Math.max(0, Math.floor((simTime - world.epoch) / DAY_SECONDS + 1e-9));
}

export function dayStart(world: WorldState, day: number): number {
  return world.epoch + day * DAY_SECONDS;
}

export function calendarOfDay(day: number): Omit<CalendarInfo, 'secondsToNextDay'> {
  const dayOfYear = ((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  const month = Math.floor(dayOfYear / DAYS_PER_MONTH);
  return {
    day,
    year: Math.floor(day / DAYS_PER_YEAR) + 1,
    dayOfYear,
    month,
    dayOfMonth: (dayOfYear % DAYS_PER_MONTH) + 1,
    season: MONTH_SEASON[month],
  };
}

export function calendarAt(world: WorldState, simTime: number): CalendarInfo {
  const day = dayIndex(world, simTime);
  return { ...calendarOfDay(day), secondsToNextDay: Math.max(0, dayStart(world, day + 1) - simTime) };
}

/** Seconds until the next day boundary (> 0). */
export function nextDayIn(world: WorldState, simTime: number): number {
  const rel = simTime - world.epoch;
  const next = (Math.floor(rel / DAY_SECONDS + 1e-9) + 1) * DAY_SECONDS;
  return Math.max(1e-6, next - rel);
}

/**
 * Game day a new calendar starts on: the first calm day of the main season
 * (deterministic from the seed). Used for new games and for saves without a world.
 */
export function calendarStartDay(seed: number): number {
  for (let d = CALENDAR_START.fromDay; d <= CALENDAR_START.toDay; d++) if (WEATHER_KINDS[weatherOn(seed, d).kind].ski >= CALENDAR_START.minSki) return d;
  return CALENDAR_START.fromDay;
}

/** Interest of a month table, interpolated between month centres. */
export function interestAt(table: readonly number[], dayOfYear: number): number {
  const x = (dayOfYear + 0.5) / DAYS_PER_MONTH - 0.5;
  const i = Math.floor(x);
  const f = x - i;
  const a = table[((i % 12) + 12) % 12];
  const b = table[(((i + 1) % 12) + 12) % 12];
  return a + (b - a) * f;
}

// ------------------------------------------------------------------ weather

export interface DayWeather {
  day: number;
  kind: WeatherId;
  /** Daily mean temperature per zone (valley, mountain, summit), °C. */
  temp: [number, number, number];
  /** Precipitation (mm water equivalent). */
  precip: number;
  /** Fresh snow per zone (cm). */
  snowfall: [number, number, number];
  /** Rain per zone (mm). */
  rain: [number, number, number];
  /** km/h */
  wind: number;
  /** m */
  visibility: number;
  /** Danger level 1 … 5 (snow and wind). */
  hazard: number;
}

interface RawWeather {
  temp: [number, number, number];
  precip: number;
  wind: number;
  pressure: number;
  snowfall: [number, number, number];
  rain: [number, number, number];
}

function rawWeather(seed: number, day: number): RawWeather {
  const W = WEATHER;
  const doy = calendarOfDay(day).dayOfYear;
  const seasonal = W.tempMean - W.tempAmplitude * Math.cos((2 * Math.PI * (doy - W.coldestDay)) / DAYS_PER_YEAR);
  const anomaly = (smoothNoise(seed, 1, day / W.anomalyLength) * 2 - 1) * W.anomaly + (hash01(seed, 11, day) - 0.5) * 1.5;
  const valley = seasonal + anomaly;
  const temp: [number, number, number] = [valley, valley + W.zoneOffset[1], valley + W.zoneOffset[2]];
  const summerness = clamp((valley - 8) / 10, 0, 1);
  const pressure = clamp(
    smoothNoise(seed, 2, day / W.pressureLength) * (1 - W.pressureJitter) + hash01(seed, 12, day) * W.pressureJitter + summerness * W.summerConvection,
    0,
    1,
  );
  const precip = pressure > W.precipThreshold ? ((pressure - W.precipThreshold) / (1 - W.precipThreshold)) * W.precipMax : 0;
  const w = smoothNoise(seed, 3, day / W.windLength) * 0.8 + hash01(seed, 13, day) * 0.2;
  const wind = W.windMin + w * w * W.windRange;
  const snowfall: [number, number, number] = [0, 0, 0];
  const rain: [number, number, number] = [0, 0, 0];
  for (let z = 0; z < 3; z++) {
    if (precip <= 0) continue;
    if (temp[z] <= W.snowLine) snowfall[z] = precip * SNOW.cmPerMm * (1 + 0.12 * z);
    else rain[z] = precip;
  }
  return { temp, precip, wind, pressure, snowfall, rain };
}

const weatherCache = new Map<string, DayWeather>();

/** Weather of a game day: a pure function of the world seed and the day. */
export function weatherOn(seed: number, day: number): DayWeather {
  const key = `${seed}:${day}`;
  const hit = weatherCache.get(key);
  if (hit) return hit;
  const W = WEATHER;
  const r = rawWeather(seed, day);
  const before = day > 0 ? rawWeather(seed, day - 1) : null;
  const before2 = day > 1 ? rawWeather(seed, day - 2) : null;
  const recentSnow = r.snowfall[1] + (before?.snowfall[1] ?? 0) + (before2?.snowfall[1] ?? 0);
  const warming = before ? r.temp[1] - before.temp[1] : 0;
  let hazard = 1 + Math.floor(recentSnow / HAZARD.snowPerLevel);
  if (r.wind > HAZARD.windBonusFrom && recentSnow > 8) hazard += 1;
  if (warming > HAZARD.warmingBonusFrom && recentSnow > 8) hazard += 1;
  hazard = clamp(hazard, 1, 5);

  const snowy = r.snowfall[1] > 0;
  let kind: WeatherId;
  if (r.precip > 0 && !snowy && r.temp[0] >= W.thunderTemp && r.precip > 8) kind = 'thunderstorm';
  else if (snowy && r.wind >= W.stormWind && r.precip >= W.heavySnowMm * 0.6) kind = 'blizzard';
  else if (snowy && r.precip >= W.heavySnowMm) kind = 'heavy_snow';
  else if (snowy) kind = 'light_snow';
  else if (r.precip > 0) kind = 'rain';
  else if (r.wind >= W.stormWind) kind = 'wind';
  else if (r.pressure >= W.fogBand[0] && r.pressure < W.fogBand[1] && r.wind < W.fogMaxWind) kind = 'fog';
  else if (r.pressure > 0.4) kind = 'overcast';
  else if (r.pressure > 0.24) kind = 'light_clouds';
  else kind = 'sunny';

  const visibility =
    kind === 'blizzard' ? 80 : kind === 'fog' ? 150 : kind === 'heavy_snow' ? 400 : kind === 'light_snow' ? 1500 : kind === 'rain' || kind === 'thunderstorm' ? 2500 : kind === 'overcast' ? 10_000 : 30_000;
  const result: DayWeather = { day, kind, temp: r.temp, precip: r.precip, snowfall: r.snowfall, rain: r.rain, wind: r.wind, visibility, hazard };
  if (weatherCache.size > 512) weatherCache.clear();
  weatherCache.set(key, result);
  return result;
}

/** Days the forecast reaches: 3 without, up to 9 with a weather station. */
export function forecastDays(levels: UpgradeLevels): number {
  return WEATHER.forecastDays + SAFETY.stationForecastDays * levels.weather_station;
}

/**
 * Forecast of the coming game days. The weather is deterministic, so the
 * forecast shows exactly the planned weather – nothing is invented, and
 * nothing changes when the day arrives.
 */
export function forecast(world: WorldState, simTime: number, levels: UpgradeLevels): DayWeather[] {
  const today = dayIndex(world, simTime);
  const out: DayWeather[] = [];
  for (let d = 0; d <= forecastDays(levels); d++) out.push(weatherOn(world.seed, today + d));
  return out;
}

// ------------------------------------------------------------------ conditions

/**
 * Everything the economy needs about one game day. Plain numbers so the
 * per-second economy reads them without any further computation.
 */
export interface Conditions {
  day: number;
  season: SeasonId;
  /** Demand factor of skiers (season interest × weather × safety), before snow. */
  ski: number;
  /** Demand factor of summer guests (0 in winter). */
  summer: number;
  /** Lifts and valley paths running for skiers / summer guests (0 or 1). */
  skiOperation: number;
  /** Capacity factor per lift (wind, storm). */
  lift: Record<LiftId, number>;
  /** Valley capacity of trails and toboggan for summer guests (guests/h). */
  summerValley: number;
  /** Snow quality bonus (fresh powder). */
  snowBonus: number;
  /** Open share per zone from the danger level. */
  hazardOpen: [number, number, number];
  /** Machine snow: efficiency per zone (0 = off) and target depth (cm). */
  machineEff: [number, number, number];
  machineTarget: number;
  /** Snow rates per zone per simulated second: dD/dt = a − b·D (without machines). */
  snowA: [number, number, number];
  snowB: number;
  /** Machine relaxation rate per second at efficiency 1. */
  machineRate: number;
  /** Cost factors. */
  energy: number;
  /** Fixed costs of facilities that stand still (off-season standby). */
  standby: number;
  satisfaction: number;
  /** Extra demand of restaurants and hotel on bad-weather days. */
  indoor: number;
  /** Running event: extra demand, revenue per guest, satisfaction. */
  eventDemand: number;
  eventRevenue: number;
  eventSatisfaction: number;
  eventId: EventId | null;
}

const ALL_LIFTS: Record<LiftId, number> = { tbar: 1, chairlift: 1, larch: 1, express: 1, gondola: 1, trails: 1 };

/** Conditions of the constant winter of 0.5.0 – the economy then computes exactly as before. */
export const NEUTRAL_CONDITIONS: Conditions = Object.freeze({
  day: 0,
  season: 'winter',
  ski: 1,
  summer: 0,
  skiOperation: 1,
  lift: ALL_LIFTS,
  summerValley: 0,
  snowBonus: 0,
  hazardOpen: [1, 1, 1],
  machineEff: [0, 0, 0],
  machineTarget: 0,
  snowA: [0, 0, 0],
  snowB: 0,
  machineRate: 0,
  energy: 1,
  standby: 1,
  satisfaction: 0,
  indoor: 0,
  eventDemand: 0,
  eventRevenue: 0,
  eventSatisfaction: 0,
  eventId: null,
}) as Conditions;

/**
 * What a day's weather means for the economy, as numbers that can also be
 * averaged: for a real day they are the exact values of that day, for the
 * season references of the forecasts they are climate means (see
 * seasonReferences). Linear in everything the investments change, so the
 * means stay exact for the forecast.
 */
export interface DayMoments {
  day: number;
  month: number;
  season: SeasonId;
  skiInterest: number;
  summerInterest: number;
  /** Weather factors of the guests (see WEATHER_KINDS). */
  skiWeather: number;
  /** Ski weather of bad days only (below 1), for the rescue station relief. */
  skiBad: number;
  summerWeather: number;
  satisfaction: number;
  indoor: number;
  /** Wind share (0 … 1 between WIND_LIMITS), storm share k = 1 − kind.lifts and their product. */
  ws: number;
  k: number;
  wsk: number;
  /** Probability of danger level ≥ 4 and 5. */
  p4: number;
  p5: number;
  /** Gain of the settled snow pack (cm per game day, fresh snow × packShare) and melt. */
  snowfall: [number, number, number];
  melt: [number, number, number];
  /** Machine efficiency by zone for 0 … 3 levels of high-performance snowmaking. */
  machine: [number, number, number][];
  fresh: number;
  energy: number;
  /** 1 in the months the snow machines may run (mean share for season references). */
  machineMonth: number;
}

function machineEffAt(temp: number, hp: number): number {
  return clamp((SNOW.machineMaxTemp + hp - temp) / SNOW.machineTempBand, 0, 1);
}

/** Exact moments of one real game day. */
export function momentsOfDay(seed: number, day: number): DayMoments {
  const w = weatherOn(seed, day);
  const kind = WEATHER_KINDS[w.kind];
  const cal = calendarOfDay(day);
  const ws = clamp((w.wind - WIND_LIMITS.from) / (WIND_LIMITS.stop - WIND_LIMITS.from), 0, 1);
  const k = 1 - kind.lifts;
  const yesterday = day > 0 ? weatherOn(seed, day - 1) : null;
  const freshCm = w.snowfall[1] + (yesterday?.snowfall[1] ?? 0);
  const melt = (z: number) => Math.max(0, w.temp[z]) * SNOW.meltPerDegree + (w.temp[z] > 0 ? w.rain[z] * SNOW.rainMelt : 0);
  return {
    day,
    month: cal.month,
    season: cal.season,
    skiInterest: interestAt(SKI_INTEREST, cal.dayOfYear),
    summerInterest: interestAt(SUMMER_INTEREST, cal.dayOfYear),
    skiWeather: kind.ski,
    skiBad: Math.min(1, kind.ski),
    summerWeather: kind.summer,
    satisfaction: kind.satisfaction,
    indoor: kind.indoor,
    ws,
    k,
    wsk: ws * k,
    p4: w.hazard >= 4 ? 1 : 0,
    p5: w.hazard >= 5 ? 1 : 0,
    // what the fresh snow adds to the settled pack
    snowfall: [w.snowfall[0] * SNOW.packShare, w.snowfall[1] * SNOW.packShare, w.snowfall[2] * SNOW.packShare],
    melt: [melt(0), melt(1), melt(2)],
    machine: [0, 1, 2, 3].map((hp) => [machineEffAt(w.temp[0], hp), machineEffAt(w.temp[1], hp), machineEffAt(w.temp[2], hp)] as [number, number, number]),
    fresh: freshCm >= SNOW.freshFrom && w.kind !== 'blizzard' ? 1 : 0,
    energy: clamp((COLD_ENERGY.from - w.temp[0]) * COLD_ENERGY.perDegree, 0, COLD_ENERGY.max),
    machineMonth: SNOW.machineMonths.includes(cal.month) ? 1 : 0,
  };
}

/** The weather-related part of the management (EconomyModifiers fields). */
export interface WorldMods {
  snowmakingEffect: number;
  windSensitivity: number;
  seasonDemand: number;
}

/**
 * Conditions from a day's moments, the built levels and the management.
 * The same code serves real days and the season references of forecasts.
 */
export function buildConditions(m: DayMoments, u: UpgradeLevels, mods: WorldMods, event: EventId | null): Conditions {
  const rescue = u.rescue_station;
  // Bad days hurt less with a rescue station (guests feel safe): relief on the loss only.
  const relief = Math.min(1, SAFETY.rescueRelief * rescue);
  const skiWeather = m.skiWeather + (1 - m.skiBad) * relief;
  const seasonDemand = mods.seasonDemand;

  // Wind and storm: capacity = 1 − s·ws − p·k + s·p·ws·k (exact for every mean).
  const p = clamp((1 - SAFETY.windProtection * u.wind_protection - SAFETY.windStation * u.weather_station) * mods.windSensitivity, SAFETY.windFloor, 1);
  const lift = {} as Record<LiftId, number>;
  for (const id of Object.keys(ALL_LIFTS) as LiftId[]) {
    if (id === 'trails') {
      lift[id] = 1;
      continue;
    }
    const s = LIFT_WIND[id as Exclude<LiftId, 'trails'>] * p;
    lift[id] = clamp(1 - s * m.ws - p * m.k + s * p * m.wsk, 0, 1);
  }

  // Danger level → open share by zone
  const av = u.avalanche_protection;
  const open4 = Math.min(1, HAZARD.level4[2] + SAFETY.avalancheLevel4 * av);
  const open5m = Math.min(1, HAZARD.level5[1] + SAFETY.avalancheLevel5Mountain * av + SAFETY.rescueLevel5Mountain * rescue);
  const open5s = Math.min(1, HAZARD.level5[2] + SAFETY.avalancheLevel5Summit * av);
  const p45 = m.p4 - m.p5;
  const hazardOpen: [number, number, number] = [1, 1 - m.p5 * (1 - open5m), 1 - p45 * (1 - open4) - m.p5 * (1 - open5s)];

  // Snow rates per second: dD/dt = a − b·D (machines added in stepSnow)
  const snowA: [number, number, number] = [0, 0, 0];
  for (let z = 0; z < 3; z++) snowA[z] = (m.snowfall[z] - m.melt[z]) / DAY_SECONDS;
  const efficiency = snowmakingEfficiency(u, mods) * m.machineMonth;
  const hp = Math.min(3, u.snowmaking_hp);
  const machineEff: [number, number, number] = [0, 0, 0];
  if (u.snowmaking > 0 && efficiency > 0) for (let z = 0; z < 3; z++) machineEff[z] = m.machine[hp][z] * efficiency;

  const summerOn = m.summerInterest > SEASON_OPEN;
  const ev = event ? EVENTS[event] : null;
  return {
    day: m.day,
    season: m.season,
    ski: m.skiInterest * skiWeather * seasonDemand,
    summer: summerOn ? m.summerInterest * m.summerWeather * seasonDemand : 0,
    skiOperation: m.skiInterest > SEASON_OPEN ? 1 : 0,
    lift,
    summerValley: summerOn
      ? SUMMER.trailBase * (u.hiking_trails > 0 ? 1 : 0.4) +
        SUMMER.trailPerLevel * Math.max(0, u.hiking_trails - 1) +
        (u.summer_toboggan > 0 ? SUMMER.tobogganBase + SUMMER.tobogganPerLevel * (u.summer_toboggan - 1) : 0)
      : 0,
    snowBonus: m.fresh * SNOW.freshBonus,
    hazardOpen,
    machineEff,
    machineTarget: machineTarget(u),
    snowA,
    snowB: 1 / (SNOW.settleDays * DAY_SECONDS),
    machineRate: machineRatePerDay(u) / DAY_SECONDS,
    energy: 1 + m.energy,
    standby: 1,
    satisfaction: m.satisfaction + SAFETY.rescueSatisfaction * rescue,
    indoor: m.indoor,
    eventDemand: ev ? ev.demand : 0,
    eventRevenue: ev ? ev.revenuePerGuest : 0,
    eventSatisfaction: ev ? ev.satisfaction : 0,
    eventId: event,
  };
}

/** Water, weather data and the piste manager make the machines more effective. */
export function snowmakingEfficiency(u: UpgradeLevels, mods: WorldMods): number {
  return (1 + SAFETY.reservoirEfficiency * u.water_reservoir) * (1 + SAFETY.stationEfficiency * u.weather_station) * mods.snowmakingEffect;
}

/** Snow depth (cm) the machines aim for. */
export function machineTarget(u: UpgradeLevels): number {
  return SNOW.machineBase + SNOW.machinePerLevel * u.snowmaking + SAFETY.hpTargetPerLevel * u.snowmaking_hp;
}

/** Machine relaxation rate per day at efficiency 1. */
export function machineRatePerDay(u: UpgradeLevels): number {
  return SNOW.ratePerLevel * u.snowmaking;
}

/** Below this interest the ski or summer operation stays closed (season edges). */
const SEASON_OPEN = 0.06;

const RELEVANT_UPGRADES = [
  'snowmaking',
  'hiking_trails',
  'summer_toboggan',
  'weather_station',
  'water_reservoir',
  'snowmaking_hp',
  'wind_protection',
  'avalanche_protection',
  'rescue_station',
] as const;

let condKey = '';
let condValue: Conditions = NEUTRAL_CONDITIONS;

/** Event running on a day (opened, not yet ended). */
export function eventOnDay(world: WorldState, day: number): EventId | null {
  for (const e of world.events.planned) if (day >= e.openDay && day < e.endDay) return e.id;
  return null;
}

/**
 * Conditions of a real game day. Cached on (seed, day, relevant levels,
 * management, event) – computed once per day in a long simulation.
 */
export function conditionsFor(world: WorldState, day: number, u: UpgradeLevels, mods: WorldMods): Conditions {
  const event = eventOnDay(world, day);
  let key = `${world.seed}|${day}|${event ?? ''}|${mods.snowmakingEffect},${mods.windSensitivity},${mods.seasonDemand}`;
  for (const id of RELEVANT_UPGRADES) key += `|${u[id]}`;
  if (key === condKey) return condValue;
  condValue = buildConditions(momentsOfDay(world.seed, day), u, mods, event);
  condKey = key;
  return condValue;
}

// ------------------------------------------------------------------ season references

/** Seed of the reference climate (the same climate for every save). */
const CLIMATE_SEED = 0x41_4c_50;
const CLIMATE_YEARS = 12;

export interface SeasonReference {
  season: SeasonId;
  /** Share of the year. */
  weight: number;
  moments: DayMoments;
  /** Typical snow depth per zone without machines (cm). */
  naturalSnow: [number, number, number];
}

let references: SeasonReference[] | null = null;

/**
 * Climate means per season, sampled once from the weather generator over
 * twelve reference years. Forecasts (upgrades, autopilot) average the
 * economy over these four references – a whole year in four evaluations.
 */
export function seasonReferences(): SeasonReference[] {
  if (references) return references;
  const acc = new Map<SeasonId, { n: number; m: DayMoments; snow: number[] }>();
  const snow = [...SNOW.start];
  const b = 1 / SNOW.settleDays;
  for (let day = 0; day < CLIMATE_YEARS * DAYS_PER_YEAR; day++) {
    const m = momentsOfDay(CLIMATE_SEED, day);
    for (let z = 0; z < 3; z++) {
      const a = m.snowfall[z] - m.melt[z];
      const next = a / b + (snow[z] - a / b) * Math.exp(-b);
      snow[z] = next > 0 ? next : 0;
    }
    if (day < DAYS_PER_YEAR) continue; // first year: spin-up of the snow pack
    let e = acc.get(m.season);
    if (!e) {
      e = { n: 0, snow: [0, 0, 0], m: { ...m, snowfall: [0, 0, 0], melt: [0, 0, 0], machine: [0, 1, 2, 3].map(() => [0, 0, 0] as [number, number, number]) } };
      for (const f of NUMERIC_MOMENTS) (e.m as unknown as Record<string, number>)[f] = 0;
      acc.set(m.season, e);
    }
    e.n++;
    for (const f of NUMERIC_MOMENTS) (e.m as unknown as Record<string, number>)[f] += (m as unknown as Record<string, number>)[f];
    for (let z = 0; z < 3; z++) {
      e.m.snowfall[z] += m.snowfall[z];
      e.m.melt[z] += m.melt[z];
      e.snow[z] += snow[z];
      for (let hp = 0; hp < 4; hp++) e.m.machine[hp][z] += m.machine[hp][z];
    }
  }
  const total = (CLIMATE_YEARS - 1) * DAYS_PER_YEAR;
  const MONTH_OF: Record<SeasonId, number> = { winter: 1, spring: 4, summer: 7, autumn: 10 };
  references = (['winter', 'spring', 'summer', 'autumn'] as SeasonId[]).map((season) => {
    const e = acc.get(season)!;
    const m = e.m;
    for (const f of NUMERIC_MOMENTS) (m as unknown as Record<string, number>)[f] /= e.n;
    for (let z = 0; z < 3; z++) {
      m.snowfall[z] /= e.n;
      m.melt[z] /= e.n;
      for (let hp = 0; hp < 4; hp++) m.machine[hp][z] /= e.n;
    }
    m.month = MONTH_OF[season];
    m.season = season;
    m.day = -1;
    return { season, weight: e.n / total, moments: m, naturalSnow: e.snow.map((x) => x / e.n) as [number, number, number] };
  });
  return references;
}

const NUMERIC_MOMENTS = [
  'skiInterest',
  'summerInterest',
  'skiWeather',
  'skiBad',
  'summerWeather',
  'satisfaction',
  'indoor',
  'ws',
  'k',
  'wsk',
  'p4',
  'p5',
  'fresh',
  'energy',
  'machineMonth',
] as const;

let climate: DayMoments[] | null = null;
const refSnowCache = new Map<string, Record<SeasonId, [number, number, number]>>();

/**
 * Typical snow per zone and season with the resort's machines: the reference
 * climate is simulated once per machine setup (snowmaking level, high-
 * performance level, efficiency) with the same snow equation as the game,
 * and the depths are averaged per season. So the forecast sees dry spells
 * and the early and late season, not only the mean weather. A few
 * milliseconds per new setup, then cached.
 */
export function referenceSnow(season: SeasonId, u: UpgradeLevels, mods: WorldMods): [number, number, number] {
  const hp = Math.min(3, u.snowmaking_hp);
  const eff = u.snowmaking > 0 ? snowmakingEfficiency(u, mods) : 0;
  const key = `${u.snowmaking}|${hp}|${eff}`;
  let hit = refSnowCache.get(key);
  if (!hit) {
    climate ??= Array.from({ length: CLIMATE_YEARS * DAYS_PER_YEAR }, (_, day) => momentsOfDay(CLIMATE_SEED, day));
    const target = machineTarget(u);
    const rate = machineRatePerDay(u);
    const b0 = 1 / SNOW.settleDays;
    const snow = [...SNOW.start];
    const acc: Record<SeasonId, { n: number; d: [number, number, number] }> = {
      winter: { n: 0, d: [0, 0, 0] },
      spring: { n: 0, d: [0, 0, 0] },
      summer: { n: 0, d: [0, 0, 0] },
      autumn: { n: 0, d: [0, 0, 0] },
    };
    for (let day = 0; day < climate.length; day++) {
      const m = climate[day];
      const e = day >= DAYS_PER_YEAR ? acc[m.season] : null;
      if (e) e.n++;
      for (let z = 0; z < 3; z++) {
        let a = m.snowfall[z] - m.melt[z];
        let b = b0;
        const g = eff * m.machineMonth * m.machine[hp][z] * rate;
        if (g > 0 && snow[z] < target) {
          a += g * target;
          b += g;
        }
        const next = a / b + (snow[z] - a / b) * Math.exp(-b);
        snow[z] = next > 0 ? next : 0;
        if (e) e.d[z] += snow[z];
      }
    }
    hit = {} as Record<SeasonId, [number, number, number]>;
    for (const id of ['winter', 'spring', 'summer', 'autumn'] as SeasonId[]) {
      const e = acc[id];
      hit[id] = [e.d[0] / e.n, e.d[1] / e.n, e.d[2] / e.n];
    }
    if (refSnowCache.size >= 64) refSnowCache.clear();
    refSnowCache.set(key, hit);
  }
  return hit[season];
}

// ------------------------------------------------------------------ snow

/** Effective snow depth of the economy: weighted mean of the zones. */
export function effectiveSnow(snow: readonly number[]): number {
  return snow[0] * SNOW.weights[0] + snow[1] * SNOW.weights[1] + snow[2] * SNOW.weights[2];
}

/** Open share of the pistes of a zone from its snow depth. */
export function zoneOpen(depth: number): number {
  return clamp((depth - SNOW.openFrom) / (SNOW.openFull - SNOW.openFrom), 0, 1);
}

/** Are the snow machines of a zone running right now? */
export function machineRunning(cond: Conditions, depth: number, z: number): boolean {
  return cond.machineEff[z] > 0 && depth < cond.machineTarget;
}

/**
 * Advances the snow of the three zones by dt seconds. Within a day all
 * rates are constant, so the linear equation dD/dt = a − b·D is solved
 * exactly (independent of the step size); the depth never drops below 0.
 */
export function stepSnow(world: WorldState, cond: Conditions, dt: number): void {
  const snow = world.snow;
  for (let z = 0; z < 3; z++) {
    const d = snow[z];
    let a = cond.snowA[z];
    let b = cond.snowB;
    if (machineRunning(cond, d, z)) {
      const g = cond.machineRate * cond.machineEff[z];
      a += g * cond.machineTarget;
      b += g;
    }
    const eq = a / b;
    const next = eq + (d - eq) * decay(b, dt);
    snow[z] = next > 0 ? next : 0;
  }
}

// exp(−b·dt) for the few (b, dt) pairs of a day – the steps of a run mostly have the same length.
const decayB = [NaN, NaN, NaN, NaN];
const decayDt = [NaN, NaN, NaN, NaN];
const decayV = [0, 0, 0, 0];
let decayNext = 0;
function decay(b: number, dt: number): number {
  for (let i = 0; i < 4; i++) if (decayB[i] === b && decayDt[i] === dt) return decayV[i];
  const i = decayNext;
  decayNext = (decayNext + 1) & 3;
  decayB[i] = b;
  decayDt[i] = dt;
  return (decayV[i] = Math.exp(-b * dt));
}

/** Share of the zones in which machines run (snowmaking costs). */
export function machineShare(world: { snow: readonly number[] } | undefined, cond: Conditions): number {
  if (!world) return 1;
  let n = 0;
  for (let z = 0; z < 3; z++) if (machineRunning(cond, world.snow[z], z)) n++;
  return n / 3;
}

// ------------------------------------------------------------------ events

export type EventBlock = 'season' | 'requires' | 'busy' | 'cooldown' | 'money' | 'planned';

export function eventAvailable(state: { world: WorldState; upgrades: UpgradeLevels; money: number; simTime: number }, id: EventId): EventBlock | null {
  const def = EVENTS[id];
  const day = dayIndex(state.world, state.simTime);
  const openDay = day + def.prepDays;
  if (!def.months.includes(calendarOfDay(openDay).month)) return 'season';
  if (def.requires.some((r) => state.upgrades[r.id] < r.level)) return 'requires';
  if (state.world.events.planned.some((e) => e.id === id)) return 'planned';
  if (state.world.events.planned.length >= MAX_EVENTS) return 'busy';
  const last = state.world.events.last[id];
  if (last !== undefined && day - last < def.cooldownDays) return 'cooldown';
  if (state.money < def.cost) return 'money';
  return null;
}

/** Events that could be planned now (for the UI and the autopilot). */
export function eventChoices(state: { world: WorldState; upgrades: UpgradeLevels; money: number; simTime: number }): { id: EventId; block: EventBlock | null }[] {
  return EVENT_IDS.map((id) => ({ id, block: eventAvailable(state, id) }));
}

export function emptyWorldEvents(): WorldState['events'] {
  return { planned: [], last: {}, held: 0 };
}

export function createWorld(seed: number, epoch: number): WorldState {
  return { seed: seed >>> 0, epoch, snow: [...SNOW.start] as [number, number, number], events: emptyWorldEvents() };
}

export function cloneWorld(w: WorldState): WorldState {
  return {
    seed: w.seed,
    epoch: w.epoch,
    snow: [w.snow[0], w.snow[1], w.snow[2]],
    events: { planned: w.events.planned.map((e) => ({ ...e })), last: { ...w.events.last }, held: w.events.held },
  };
}

/** Summer operation helper for the economy: is the lift running for summer guests? */
export function summerLift(id: LiftId): boolean {
  return id === 'trails' || SUMMER_LIFTS[id as Exclude<LiftId, 'trails'>];
}

// ------------------------------------------------------------------ state helpers

type WorldStateful = Pick<GameState, 'world' | 'upgrades' | 'simTime'>;

/** Conditions of the current game day of a state. */
export function currentConditions(state: WorldStateful, mods: WorldMods): Conditions {
  return conditionsFor(state.world, dayIndex(state.world, state.simTime), state.upgrades, mods);
}

export function emptyWorldReport(): WorldReport {
  return { weather: {}, seasons: [], events: [], closureDays: 0, snowMin: -1, snowMax: -1, fromDay: -1, toDay: -1 };
}

/** Did safety rules close lifts or pistes on this day (danger level, storm)? */
export function isClosureDay(cond: Conditions, u: UpgradeLevels): boolean {
  if (cond.skiOperation === 0 && cond.summer === 0) return false;
  if (cond.hazardOpen[1] < 0.999 || (cond.hazardOpen[2] < 0.999 && u.gondola + u.express_lift > 0)) return true;
  for (const def of LIFT_ROWS) if ((def.upgrade === null || u[def.upgrade] > 0) && cond.lift[def.id] < 0.75) return true;
  return false;
}

const LIFT_ROWS: { id: Exclude<LiftId, 'trails'>; upgrade: keyof UpgradeLevels | null }[] = [
  { id: 'tbar', upgrade: null },
  { id: 'chairlift', upgrade: 'chairlift' },
  { id: 'larch', upgrade: 'larch_lift' },
  { id: 'express', upgrade: 'express_lift' },
  { id: 'gondola', upgrade: 'gondola' },
];

/** Records a game day in the report (once per day and report). */
export function recordDay(report: WorldReport, world: WorldState, cond: Conditions, u: UpgradeLevels): void {
  const day = cond.day;
  if (day <= report.toDay) return;
  if (report.fromDay < 0) report.fromDay = day;
  else if (calendarOfDay(day).season !== calendarOfDay(report.toDay).season) report.seasons.push(calendarOfDay(day).season);
  report.toDay = day;
  const kind = weatherOn(world.seed, day).kind;
  report.weather[kind] = (report.weather[kind] ?? 0) + 1;
  if (isClosureDay(cond, u)) report.closureDays++;
}

/** Tracks the snow range of a report (effective depth). */
export function recordSnow(report: WorldReport, depth: number): void {
  if (report.snowMin < 0 || depth < report.snowMin) report.snowMin = depth;
  if (depth > report.snowMax) report.snowMax = depth;
}

/**
 * Day change: events that end today are finished – their reputation is
 * credited exactly once (the event leaves the plan in the same step).
 */
export function finishEvents(state: Pick<GameState, 'world' | 'simTime' | 'reputation'>, report: WorldReport | null): void {
  const day = dayIndex(state.world, state.simTime);
  const ev = state.world.events;
  if (ev.planned.length === 0) return;
  const keep: PlannedEvent[] = [];
  for (const e of ev.planned) {
    if (e.endDay > day) {
      keep.push(e);
      continue;
    }
    const def = EVENTS[e.id];
    state.reputation = Math.min(100, state.reputation + def.reputation);
    ev.last[e.id] = e.endDay;
    ev.held++;
    report?.events.push({ id: e.id, reputation: def.reputation, revenue: e.earned });
  }
  ev.planned = keep;
}

/** Books event revenue to the running event (for its report line). */
export function creditEvent(world: WorldState, id: EventId, amount: number): void {
  for (const e of world.events.planned) if (e.id === id) e.earned += amount;
}

export type PlanEventResult = { ok: true; state: GameState; cost: number } | { ok: false; reason: EventBlock };

/**
 * Plans an event: the preparation starts today, the costs are paid now, the
 * event opens after its preparation days. No obligation – nothing happens
 * if the player never plans one. Pure: returns a new state.
 */
export function planEvent(state: GameState, id: EventId, auto = false): PlanEventResult {
  const block = eventAvailable(state, id);
  if (block) return { ok: false, reason: block };
  const def = EVENTS[id];
  const day = dayIndex(state.world, state.simTime);
  const next: GameState = { ...state, world: cloneWorld(state.world) };
  next.money = state.money - def.cost;
  const openDay = day + def.prepDays;
  next.world.events.planned.push({ id, planDay: day, openDay, endDay: openDay + def.days, cost: def.cost, auto, earned: 0 });
  return { ok: true, state: next, cost: def.cost };
}

// ------------------------------------------------------------------ view

/** What the renderer needs to show the day: purely descriptive, read-only. */
export interface WorldLook {
  season: SeasonId;
  month: number;
  dayOfYear: number;
  kind: WeatherId;
  /** Snow pack per zone (cm): valley, mountain, summit. */
  snow: [number, number, number];
  /** Falling precipitation and its strength 0 … 1. */
  precip: 'snow' | 'rain' | null;
  intensity: number;
  /** Fog density 0 … 1 and wind 0 … 1. */
  fog: number;
  wind: number;
  /** Autumn colours of the meadows and larches 0 … 1. */
  autumn: number;
  /** Snow machines running in at least one zone (cannon spray). */
  machines: boolean;
}

/** The look of the current game day (season, weather, snow) for the renderer and the 2D view. */
export function worldLook(state: Pick<GameState, 'world' | 'simTime' | 'upgrades'>): WorldLook {
  const day = dayIndex(state.world, state.simTime);
  const cal = calendarOfDay(day);
  const w = weatherOn(state.world.seed, day);
  const snowing = w.snowfall[1] > 0 || w.snowfall[0] > 0;
  const precip = w.precip > 0 ? (snowing ? 'snow' : 'rain') : null;
  const intensity = precip ? clamp(0.25 + w.precip / 20, 0.25, 1) : 0;
  const fog = w.kind === 'fog' ? 0.85 : w.kind === 'blizzard' ? 0.7 : w.kind === 'heavy_snow' ? 0.45 : w.kind === 'rain' || w.kind === 'thunderstorm' ? 0.3 : w.kind === 'overcast' ? 0.15 : 0;
  // October and November: larches and meadows turn golden
  const autumn = clamp(1 - Math.abs(cal.dayOfYear - 315) / 45, 0, 1);
  return {
    season: cal.season,
    month: cal.month,
    dayOfYear: cal.dayOfYear,
    kind: w.kind,
    snow: [state.world.snow[0], state.world.snow[1], state.world.snow[2]],
    precip,
    intensity,
    fog,
    wind: clamp((w.wind - 10) / 70, 0, 1),
    autumn,
    machines: state.upgrades.snowmaking > 0 && machinesRunning(state.world, conditionsFor(state.world, day, state.upgrades, LOOK_MODS)),
  };
}

const LOOK_MODS: WorldMods = { snowmakingEffect: 1, windSensitivity: 1, seasonDemand: 1 };

function machinesRunning(world: WorldState, cond: Conditions): boolean {
  return machineRunning(cond, world.snow[0], 0) || machineRunning(cond, world.snow[1], 1) || machineRunning(cond, world.snow[2], 2);
}

/** The constant winter look (visual preference «immer Winter», games without a world). */
export const WINTER_LOOK: WorldLook = Object.freeze({
  season: 'winter',
  month: 1,
  dayOfYear: 45,
  kind: 'light_clouds',
  snow: [45, 70, 90] as [number, number, number],
  precip: 'snow',
  intensity: 0.35,
  fog: 0,
  wind: 0.2,
  autumn: 0,
  machines: true,
}) as WorldLook;
