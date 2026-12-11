/**
 * Phase 06 – living world: calendar, weather, snow, seasons, summer guests,
 * events. All tuning of the year-round simulation lives here (balancing
 * values only in src/game/config). Interpreted by src/game/world.ts.
 */
import type { SegmentId } from './guests';
import type { LiftId, PisteId, UpgradeId } from '../types';

// ---------------------------------------------------------------- calendar

/**
 * Length of one game year in simulated seconds. Configurable between 28 and
 * 56 days; the default of 42 days gives a first winter of 14 days, about the
 * time a new resort needs for its first full build (see docs/SEASONS.md).
 */
export const YEAR_DAYS_OPTIONS = [28, 42, 56] as const;
export const YEAR_SECONDS = 42 * 24 * 3600;
/** 12 months × 30 game days. */
export const DAYS_PER_YEAR = 360;
export const DAYS_PER_MONTH = 30;
/** One game day in simulated seconds (2 h 48 min at the default year). */
export const DAY_SECONDS = YEAR_SECONDS / DAYS_PER_YEAR;

/**
 * Calendar start of a new resort and of saves from 0.5.0 and older: the first
 * calm day (ski demand factor ≥ CALENDAR_START.minSki) from 16 December on, so
 * the first minutes play like before Phase 06 (main season, no storm).
 */
export const CALENDAR_START = { fromDay: 15, toDay: 29, minSki: 0.97 } as const;

/** The game year starts on 1 December (start of the ski season). */
export const MONTHS = ['Dezember', 'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November'] as const;
export const MONTHS_SHORT = ['Dez', 'Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov'] as const;

export const SEASON_IDS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type SeasonId = (typeof SEASON_IDS)[number];
export const SEASON_NAMES: Record<SeasonId, string> = { winter: 'Winter', spring: 'Frühling', summer: 'Sommer', autumn: 'Herbst' };
/** Season of each month (index 0 = December). */
export const MONTH_SEASON: readonly SeasonId[] = ['winter', 'winter', 'winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'summer', 'summer', 'autumn', 'autumn'];

/**
 * Demand interest per month (index 0 = December), interpolated linearly
 * between month centres. Ski interest averages 1 over December–March, so the
 * first winter earns like the constant winter of 0.5.0.
 */
export const SKI_INTEREST = [1.0, 1.0, 1.05, 0.95, 0.7, 0.2, 0, 0, 0, 0, 0.12, 0.55] as const;
export const SUMMER_INTEREST = [0, 0, 0, 0, 0.2, 0.6, 0.9, 1.05, 1.05, 0.9, 0.6, 0.12] as const;

// ---------------------------------------------------------------- weather

export const WEATHER_IDS = [
  'sunny',
  'light_clouds',
  'overcast',
  'light_snow',
  'heavy_snow',
  'fog',
  'wind',
  'blizzard',
  'rain',
  'thunderstorm',
] as const;
export type WeatherId = (typeof WEATHER_IDS)[number];

export interface WeatherKindDefinition {
  name: string;
  /** Demand of skiers and of summer guests on such a day (1 = neutral). */
  ski: number;
  summer: number;
  /** Mood of the guests (satisfaction addition). */
  satisfaction: number;
  /** Share of guests that prefer indoor offers (restaurants, hotel). */
  indoor: number;
  /** Extra factor on every lift (storms). */
  lifts: number;
}

export const WEATHER_KINDS: Record<WeatherId, WeatherKindDefinition> = {
  sunny: { name: 'Sonnenschein', ski: 1.08, summer: 1.12, satisfaction: 0.02, indoor: 0, lifts: 1 },
  light_clouds: { name: 'Leicht bewölkt', ski: 1.03, summer: 1.04, satisfaction: 0.01, indoor: 0, lifts: 1 },
  overcast: { name: 'Stark bewölkt', ski: 0.97, summer: 0.92, satisfaction: 0, indoor: 0.05, lifts: 1 },
  light_snow: { name: 'Leichter Schneefall', ski: 0.98, summer: 0.6, satisfaction: 0.01, indoor: 0.05, lifts: 1 },
  heavy_snow: { name: 'Starker Schneefall', ski: 0.86, summer: 0.4, satisfaction: -0.01, indoor: 0.12, lifts: 0.95 },
  fog: { name: 'Nebel', ski: 0.88, summer: 0.8, satisfaction: -0.02, indoor: 0.08, lifts: 1 },
  wind: { name: 'Wind', ski: 0.93, summer: 0.9, satisfaction: -0.01, indoor: 0.05, lifts: 1 },
  blizzard: { name: 'Schneesturm', ski: 0.6, summer: 0.3, satisfaction: -0.03, indoor: 0.25, lifts: 0.75 },
  rain: { name: 'Regen', ski: 0.72, summer: 0.62, satisfaction: -0.03, indoor: 0.2, lifts: 1 },
  thunderstorm: { name: 'Gewitter', ski: 0.7, summer: 0.55, satisfaction: -0.03, indoor: 0.22, lifts: 0.85 },
};

export const WEATHER = {
  /** Valley temperature: mean, amplitude (coldest mid-January = day 45). */
  tempMean: 4,
  tempAmplitude: 10,
  coldestDay: 45,
  /** Correlated anomaly ±°C, correlation length in days. */
  anomaly: 4.5,
  anomalyLength: 5,
  /** Temperature offset of the zones (valley, mountain, summit). */
  zoneOffset: [0, -4, -8] as readonly number[],
  /** Pressure noise: correlation length (days), threshold for precipitation. */
  pressureLength: 3.5,
  pressureJitter: 0.22,
  precipThreshold: 0.56,
  /** Precipitation at the strongest systems (mm water equivalent per day). */
  precipMax: 32,
  /** Summer convection: extra precipitation chance on warm days. */
  summerConvection: 0.08,
  /** Snow falls up to this zone temperature (°C). */
  snowLine: 0.5,
  heavySnowMm: 14,
  rainHeavyMm: 18,
  /** Wind: correlation length (days) and speed range (km/h). */
  windLength: 2.5,
  windMin: 4,
  windRange: 92,
  windDay: 45,
  stormWind: 55,
  /** Fog band of the pressure noise without precipitation. */
  fogBand: [0.46, 0.56] as readonly number[],
  fogMaxWind: 15,
  thunderTemp: 17,
  /** Days a forecast reaches without a weather station. */
  forecastDays: 3,
};

// ---------------------------------------------------------------- snow

export const SNOW_ZONES = ['valley', 'mountain', 'summit'] as const;
export type SnowZone = (typeof SNOW_ZONES)[number];
export const SNOW_ZONE_NAMES: Record<SnowZone, string> = { valley: 'Tal', mountain: 'Berg', summit: 'Gipfel' };

/** Altitude zone of every piste (aggregated snow per zone). */
export const PISTE_ZONE: Record<PisteId, number> = { beginner: 0, blue: 0, larch_blue: 1, red: 1, black: 2 };

export const SNOW = {
  /** Depth of a new resort on 1 December (cm) per zone. */
  start: [38, 58, 82] as readonly number[],
  /** Weights of the zones in the effective snow depth of the economy. */
  weights: [0.3, 0.45, 0.25] as readonly number[],
  /** 1 mm precipitation = this many cm of fresh snow (danger level, powder, forecast). */
  cmPerMm: 1.0,
  /** Share of the fresh snow that stays in the settled snow pack. */
  packShare: 0.45,
  /** Melting per °C above 0 and per mm of rain (cm per game day). */
  meltPerDegree: 2.4,
  rainMelt: 0.35,
  /** Settling and wear: relaxation time of the snow pack (game days). */
  settleDays: 30,
  /** Pistes open from this depth on, fully from openFull (cm). */
  openFrom: 10,
  openFull: 25,
  /** Fresh snow bonus on snow quality (powder) from 10 cm in the last two days. */
  freshFrom: 10,
  freshBonus: 0.08,
  // Snowmaking (machine snow)
  /** Target depth of the machines: base + per level of snowmaking (cm). */
  machineBase: 25,
  machinePerLevel: 9,
  /** Production strength per level (1 / game days of relaxation). */
  ratePerLevel: 0.08,
  /** Machines run up to this zone temperature (°C) … fully below it minus the band. */
  machineMaxTemp: -1,
  machineTempBand: 3,
  /** Months (index from December) in which machines run: November–March. */
  machineMonths: [0, 1, 2, 3, 11] as readonly number[],
  /** Share of the snowmaking costs when the machines stand still. */
  idleCostShare: 0.35,
};

// ---------------------------------------------------------------- lifts and weather

/** Wind sensitivity of the lifts: share of the capacity lost at full storm. */
export const LIFT_WIND: Record<Exclude<LiftId, 'trails'>, number> = { tbar: 0.3, chairlift: 0.8, larch: 0.8, express: 0.85, gondola: 1 };
/** Wind (km/h) at which losses start and at which a fully sensitive lift stops. */
export const WIND_LIMITS = { from: 45, stop: 85 } as const;
/** Lifts that also run in summer (hikers, bikers, excursionists). */
export const SUMMER_LIFTS: Record<Exclude<LiftId, 'trails'>, boolean> = { tbar: false, chairlift: true, larch: true, express: true, gondola: true };

/** Danger level (1–5) from new snow and wind; closures by zone at high levels. */
export const HAZARD = {
  /** Fresh snow (cm, mountain zone, last 3 days) per level step. */
  snowPerLevel: 22,
  windBonusFrom: 50,
  warmingBonusFrom: 4,
  /** Open share of the summit / mountain pistes at level 4 and 5 without protection. */
  level4: [1, 1, 0] as readonly number[],
  level5: [1, 0.5, 0] as readonly number[],
};

/**
 * Effects of the safety and weather infrastructure (per level). Every value
 * acts on a computed quantity (lift share, open pistes, machine snow, mood) –
 * see docs/WEATHER_SYSTEM.md.
 */
export const SAFETY = {
  /** Wind sensitivity of all lifts: −share per level of wind protection / weather station (min. floor). */
  windProtection: 0.18,
  windStation: 0.08,
  windFloor: 0.25,
  /** Avalanche protection: open share added at danger level 4 (summit) and 5 (mountain, summit). */
  avalancheLevel4: 0.6,
  avalancheLevel5Mountain: 0.25,
  avalancheLevel5Summit: 0.35,
  /** Rescue station: open share at level 5 (mountain), relief of bad-weather demand, guest mood. */
  rescueLevel5Mountain: 0.1,
  rescueRelief: 0.05,
  rescueSatisfaction: 0.008,
  /** Water reservoir and weather station: machine efficiency per level. */
  reservoirEfficiency: 0.3,
  stationEfficiency: 0.05,
  /** High-performance snowmaking: extra target depth (cm) per level; also runs up to 1 °C warmer per level. */
  hpTargetPerLevel: 8,
  /** Weather station: extra forecast days per level. */
  stationForecastDays: 2,
};

/** Off-season: fixed costs of facilities that do not run (standby, insurance). */
export const STANDBY_COST_SHARE = 0.45;

/** Energy costs on cold days: +share per °C below −5 °C (valley), capped. */
export const COLD_ENERGY = { from: -5, perDegree: 0.012, max: 0.18 } as const;

// ---------------------------------------------------------------- summer guests

/**
 * The same five markets come in summer with other activities – no extra
 * guests are invented and no guest is counted twice: on every day a market
 * either skis or does summer activities (in spring and autumn partly both).
 */
export interface SummerProfile {
  label: string;
  needs: string;
  /** Size of the summer market relative to the winter market of the group. */
  market: number;
  base: number;
  /** Attraction per summer lift / offer (level 1; levelScale for more levels). */
  lifts: Partial<Record<LiftId, number>>;
  offers: Partial<Record<UpgradeId, number>>;
  /** Use of the valley offers (trails, toboggan) instead of the lifts. */
  valleyShare: number;
  elasticity: number;
}

export const SUMMER_PROFILES: Record<SegmentId, SummerProfile> = {
  beginners: {
    label: 'Spaziergänger',
    needs: 'Leichte Wege im Tal, Gastronomie',
    market: 0.8,
    base: 0.12,
    lifts: { chairlift: 0.05, larch: 0.03 },
    offers: { hiking_trails: 0.35, viewing_platform: 0.05, summer_toboggan: 0.06 },
    valleyShare: 0.85,
    elasticity: 1.1,
  },
  families: {
    label: 'Familien (Sommer)',
    needs: 'Rodelbahn, Wege, Spielplätze',
    market: 0.9,
    base: 0.1,
    lifts: { chairlift: 0.06, gondola: 0.12 },
    offers: { hiking_trails: 0.15, summer_toboggan: 0.35, viewing_platform: 0.06, bike_rental: 0.04 },
    valleyShare: 0.55,
    elasticity: 1.25,
  },
  intermediate: {
    label: 'Wanderer',
    needs: 'Markierte Wanderwege, Bergbahnen, Hütten',
    market: 0.85,
    base: 0.08,
    lifts: { chairlift: 0.08, larch: 0.06, express: 0.08, gondola: 0.14 },
    offers: { hiking_trails: 0.4, viewing_platform: 0.06 },
    valleyShare: 0.3,
    elasticity: 0.95,
  },
  experts: {
    label: 'Mountainbiker',
    needs: 'Bike-Strecken, Bahnen mit Radtransport, Verleih',
    market: 0.7,
    base: 0.02,
    lifts: { chairlift: 0.06, express: 0.08, gondola: 0.08 },
    offers: { bike_trails: 0.55, bike_rental: 0.1 },
    valleyShare: 0.15,
    elasticity: 0.85,
  },
  tourists: {
    label: 'Ausflügler',
    needs: 'Gondel, Aussicht, Panorama-Restaurant',
    market: 1.0,
    base: 0.08,
    lifts: { chairlift: 0.06, express: 0.06, gondola: 0.4 },
    offers: { viewing_platform: 0.3, summer_toboggan: 0.05, hiking_trails: 0.05 },
    valleyShare: 0.2,
    elasticity: 0.8,
  },
};

export const SUMMER = {
  /**
   * Size of all summer markets relative to the winter markets (scales
   * SummerProfile.market). Calibrated so that a resort with the summer offers
   * earns over the year about what the constant winter of 0.5.0 paid.
   */
  marketScale: 4,
  /** Lift rides of a summer guest relative to a skier (one ride up instead of laps). */
  liftRides: 0.5,
  /** Summer lift ticket relative to the ski pass. */
  ticketShare: 0.65,
  /** Valley capacity (guests/h) of the hiking trails and the toboggan run. */
  trailBase: 380,
  trailPerLevel: 320,
  tobogganBase: 260,
  tobogganPerLevel: 160,
  /** Comfort/variety satisfaction per trail level. */
  trailSatisfaction: 0.015,
  baseSatisfaction: 0.04,
};

// ---------------------------------------------------------------- events

export const EVENT_IDS = ['ski_race', 'christmas_market', 'bike_race', 'summer_festival', 'hiking_days'] as const;
export type EventId = (typeof EVENT_IDS)[number];

export interface EventDefinition {
  id: EventId;
  name: string;
  description: string;
  /** Months (index from December) in which the event can take place. */
  months: readonly number[];
  cost: number;
  /** Preparation and duration in game days. */
  prepDays: number;
  days: number;
  /** Extra demand of the in-season guests while it runs. */
  demand: number;
  /** Entry fees / sponsoring per guest while it runs. */
  revenuePerGuest: number;
  /** Reputation on completion (points) and satisfaction while it runs. */
  reputation: number;
  satisfaction: number;
  requires: { id: UpgradeId; level: number }[];
  /** Minimum game days between two events of this kind. */
  cooldownDays: number;
}

export const EVENTS: Record<EventId, EventDefinition> = {
  ski_race: {
    id: 'ski_race',
    name: 'Skirennen am Arvenhorn',
    description: 'Ein regionales Rennen auf der roten Piste. Zuschauer, Fahrer und Medien bringen Gäste und Ansehen.',
    months: [1, 2, 3],
    cost: 45_000,
    prepDays: 2,
    days: 2,
    demand: 0.12,
    revenuePerGuest: 2.5,
    reputation: 3,
    satisfaction: 0.02,
    requires: [{ id: 'red_piste', level: 1 }],
    cooldownDays: 30,
  },
  christmas_market: {
    id: 'christmas_market',
    name: 'Weihnachtsmarkt im Dorf',
    description: 'Stände, Glühwein und Lichter im Tal. Zieht Familien und Ausflügler an und füllt Restaurants und Unterkünfte.',
    months: [0],
    cost: 18_000,
    prepDays: 1,
    days: 3,
    demand: 0.08,
    revenuePerGuest: 1.5,
    reputation: 2,
    satisfaction: 0.02,
    requires: [{ id: 'restaurant', level: 1 }],
    cooldownDays: 60,
  },
  bike_race: {
    id: 'bike_race',
    name: 'Mountainbike-Rennen',
    description: 'Ein Downhill- und Enduro-Wochenende auf den Bike-Strecken. Braucht ausgebaute Strecken.',
    months: [7, 8, 9],
    cost: 40_000,
    prepDays: 2,
    days: 2,
    demand: 0.14,
    revenuePerGuest: 2.5,
    reputation: 3,
    satisfaction: 0.02,
    requires: [{ id: 'bike_trails', level: 2 }],
    cooldownDays: 30,
  },
  summer_festival: {
    id: 'summer_festival',
    name: 'Bergsommer-Fest',
    description: 'Musik, Alpkäse und Abendfahrten mit der Bahn. Ein Fest für alle Sommergäste.',
    months: [6, 7, 8],
    cost: 30_000,
    prepDays: 2,
    days: 3,
    demand: 0.1,
    revenuePerGuest: 2,
    reputation: 2,
    satisfaction: 0.02,
    requires: [{ id: 'mountain_hut', level: 1 }],
    cooldownDays: 45,
  },
  hiking_days: {
    id: 'hiking_days',
    name: 'Wandertage mit Bergführern',
    description: 'Geführte Touren, Kräuterwanderung und Sonnenaufgang am Gipfel. Ruhig und beliebt.',
    months: [6, 7, 8, 9, 10],
    cost: 12_000,
    prepDays: 1,
    days: 3,
    demand: 0.07,
    revenuePerGuest: 1,
    reputation: 1.5,
    satisfaction: 0.015,
    requires: [{ id: 'hiking_trails', level: 1 }],
    cooldownDays: 30,
  },
};

/** At most this many events planned or running at the same time. */
export const MAX_EVENTS = 2;
