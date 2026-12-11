import { BALANCE } from './config/balance';
import { SEGMENT_IDS, SEGMENTS } from './config/guests';
import { AREA_ATTRACTION_PER_PISTE_LEVEL, BASE_GROOMING_NEED, BUILDINGS, FLEET, levelScale, LIFTS, MEAL_SPILL, PISTES, TECHNICAL, type BuildingDefinition } from './config/resort';
import { UPGRADES } from './config/upgrades';
import { PISTE_ZONE, STANDBY_COST_SHARE, SNOW, SUMMER, SUMMER_PROFILES } from './config/world';
import {
  buildConditions,
  effectiveSnow,
  machineShare,
  NEUTRAL_CONDITIONS,
  referenceSnow,
  seasonReferences,
  summerLift,
  zoneOpen,
  type Conditions,
} from './world';
import {
  UPGRADE_IDS,
  type BuildingEconomy,
  type Bottleneck,
  type FleetEconomy,
  type GroomingEconomy,
  type PisteEconomy,
  type CostItem,
  type Economy,
  type EconomyModifiers,
  type GameState,
  type LiftCapacity,
  type RevenueItem,
  type SegmentEconomy,
  type UpgradeId,
  type UpgradeLevels,
} from './types';

/** Lookup tables for the hot simulation path (config is constant). */
const BUILDING_BY_ID = new Map(BUILDINGS.map((b) => [b.id, b]));
const LIFT_BY_ID = new Map(LIFTS.map((l) => [l.id, l]));
const BUILDING_INDEX = new Map(BUILDINGS.map((b, i) => [b.id, i]));
const SEG_CAR_SHARE = SEGMENT_IDS.map((id) => SEGMENTS[id].carShare);
const SEG_WAIT_SENSITIVITY = SEGMENT_IDS.map((id) => SEGMENTS[id].waitSensitivity);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const NO_MODIFIERS: EconomyModifiers = Object.freeze({
  demand: 1,
  liftCapacity: 1,
  satisfaction: 0,
  costs: 1,
  energy: 1,
  maintenance: 1,
  vehicles: 1,
  goods: 1,
  snowmaking: 1,
  grooming: 1,
  snowQuality: 0,
  gastronomy: 1,
  lodging: 1,
  services: 1,
  pisteCapacity: 1,
  payroll: 0,
  snowmakingEffect: 1,
  windSensitivity: 1,
  seasonDemand: 1,
});

/** Natural (weather-driven) snow depth in cm, deterministic in simulated time. */
export function naturalSnowDepth(simTime: number): number {
  const s = BALANCE.snow;
  return (
    s.naturalMean +
    s.wave1Amplitude * Math.sin((2 * Math.PI * simTime) / s.wave1Period) +
    s.wave2Amplitude * Math.sin((2 * Math.PI * simTime) / s.wave2Period + 1.3)
  );
}

export function snowTarget(simTime: number, upgrades: UpgradeLevels): number {
  return naturalSnowDepth(simTime) + upgrades.snowmaking * UPGRADES.snowmaking.effectPerLevel;
}

/** Long-term average snow depth (weather averaged out) – used for forecasts. */
export function averageSnowDepth(upgrades: UpgradeLevels): number {
  return BALANCE.snow.naturalMean + upgrades.snowmaking * UPGRADES.snowmaking.effectPerLevel;
}

export function snowQuality(depth: number): number {
  const s = BALANCE.snow;
  return clamp((depth - s.qualityLow) / s.qualityRange, s.qualityMin, 1);
}

export function tbarCapacity(upgrades: UpgradeLevels): number {
  return BALANCE.liftBaseCapacity * (1 + UPGRADES.lift_capacity.effectPerLevel * upgrades.lift_capacity);
}

export function chairliftCapacity(upgrades: UpgradeLevels): number {
  const level = upgrades.chairlift;
  if (level <= 0) return 0;
  return BALANCE.chairliftBaseCapacity + UPGRADES.chairlift.effectPerLevel * (level - 1);
}

/** Is a piste of the network open (built)? */
export function pisteOpen(upgrades: UpgradeLevels, id: PisteEconomy['id']): boolean {
  if (id === 'beginner') return true;
  if (id === 'blue') return upgrades.blue_piste > 0;
  const def = PISTES.find((p) => p.id === id);
  return !!def && upgrades[def.upgrade] > 0;
}

/**
 * Capacity per lift. Guests are counted once at the resort entrance, the
 * lifts only limit how many of them can be transported per hour. A new lift
 * transports guests only once a piste starts at its top station.
 * `usage` is filled in by computeEconomy.
 */
export function liftCapacities(upgrades: UpgradeLevels): LiftCapacity[] {
  const tbar = tbarCapacity(upgrades);
  const lifts: LiftCapacity[] = [{ id: 'tbar', label: 'Schlepplift', capacity: tbar, builtCapacity: tbar, connected: true, usage: 0 }];
  if (upgrades.chairlift > 0) {
    // The cat track always connects the Schwarzgrat chairlift to the beginner piste.
    const chair = chairliftCapacity(upgrades);
    lifts.push({ id: 'chairlift', label: 'Sesselbahn Schwarzgrat', capacity: chair, builtCapacity: chair, connected: true, usage: 0 });
  }
  for (const def of LIFTS) {
    const level = def.upgrade ? upgrades[def.upgrade] : 1;
    if (level <= 0) continue;
    const built = def.baseCapacity + def.perLevel * (level - 1);
    const connected = def.serves.some((p) => pisteOpen(upgrades, p));
    lifts.push({ id: def.id, label: def.name, capacity: connected ? built : 0, builtCapacity: built, connected, usage: 0 });
  }
  return lifts;
}

export function liftCapacity(upgrades: UpgradeLevels): number {
  return liftCapacities(upgrades).reduce((s, l) => s + l.capacity, 0);
}

function connectedLift(upgrades: UpgradeLevels, upgrade: UpgradeId): boolean {
  const def = LIFTS.find((l) => l.upgrade === upgrade);
  return !!def && upgrades[upgrade] > 0 && def.serves.some((p) => pisteOpen(upgrades, p));
}

/** Vehicles and parking slots of the fleet. */
export function fleetOf(upgrades: UpgradeLevels): FleetEconomy {
  let vehicles = 0;
  for (const id of UPGRADE_IDS) if (UPGRADES[id].kind === 'vehicle') vehicles += upgrades[id];
  return { vehicles, slots: FLEET.baseSlots + UPGRADES.vehicle_hall.effectPerLevel * upgrades.vehicle_hall };
}

/**
 * Night grooming: the original snow groomer (power 1) prepares the beginner
 * and Schwarzgrat pistes (need 1.0). Every further piste needs more power –
 * without additional vehicles the grooming plan only partly takes effect.
 */
export function groomingOf(upgrades: UpgradeLevels): GroomingEconomy {
  const hall = 1 + FLEET.hallPowerBonus * upgrades.vehicle_hall;
  const power =
    (FLEET.basePower +
      UPGRADES.groomer_compact.effectPerLevel * upgrades.groomer_compact +
      UPGRADES.groomer_winch.effectPerLevel * upgrades.groomer_winch) *
    hall;
  let need = BASE_GROOMING_NEED.beginner + (upgrades.blue_piste > 0 ? BASE_GROOMING_NEED.blue : 0);
  for (const p of PISTES) {
    if (upgrades[p.upgrade] <= 0) continue;
    const steep = p.difficulty === 'black' && upgrades.groomer_winch <= 0 ? FLEET.blackWithoutWinch : 1;
    need += p.groomingNeed * steep;
  }
  return { power, need, coverage: need > 0 ? Math.min(1, power / need) : 1 };
}

/** Workshop and service vehicles lower maintenance and lift energy costs. */
export function technicalCostFactor(upgrades: UpgradeLevels): number {
  const reduction =
    UPGRADES.workshop.effectPerLevel * upgrades.workshop + UPGRADES.service_vehicle.effectPerLevel * upgrades.service_vehicle;
  return 1 - Math.min(TECHNICAL.maxCostReduction, reduction);
}

/** Car guests per hour the parking lot can take. */
export function parkingCapacity(upgrades: UpgradeLevels): number {
  return (
    BALANCE.parkingBaseCapacity * (1 + UPGRADES.parking.effectPerLevel * upgrades.parking) +
    UPGRADES.parking_garage.effectPerLevel * upgrades.parking_garage
  );
}

export function parkingFee(upgrades: UpgradeLevels): number {
  return upgrades.parking > 0 ? BALANCE.parkingFeeBase + BALANCE.parkingFeePerLevel * upgrades.parking : 0;
}

/** Open pistes with their comfortable capacity (before grooming and patrol). */
export function pisteList(upgrades: UpgradeLevels): PisteEconomy[] {
  const p = BALANCE.piste;
  const list: PisteEconomy[] = [
    { id: 'beginner', label: 'Anfängerpiste Arvenhang', difficulty: 'beginner', level: 1, capacity: p.beginnerCapacity, served: true },
  ];
  if (upgrades.blue_piste > 0) {
    list.push({
      id: 'blue',
      label: 'Blaue Piste Schwarzgrat',
      difficulty: 'blue',
      level: upgrades.blue_piste,
      capacity: p.blueCapacity + p.bluePerLevel * (upgrades.blue_piste - 1),
      served: upgrades.chairlift > 0,
    });
  }
  for (const def of PISTES) {
    const level = upgrades[def.upgrade];
    if (level <= 0) continue;
    const served = LIFTS.some((l) => l.serves.includes(def.id) && (l.upgrade === null || upgrades[l.upgrade] > 0));
    list.push({ id: def.id, label: def.name, difficulty: def.difficulty, level, capacity: def.capacity + def.perLevel * (level - 1), served });
  }
  return list;
}

export function pisteCapacity(upgrades: UpgradeLevels): number {
  const p = BALANCE.piste;
  const base = pisteList(upgrades).reduce((s, x) => s + (x.served ? x.capacity : 0), 0);
  const groomed = 1 + p.groomingBonusPerLevel * upgrades.piste_grooming * groomingOf(upgrades).coverage;
  const patrol = 1 + UPGRADES.snowmobile.effectPerLevel * upgrades.snowmobile;
  return base * groomed * patrol;
}

/** Fair ticket price for the current offer (a larger ski area is worth more). */
export function referencePrice(upgrades: UpgradeLevels): number {
  let price =
    BALANCE.ticketBasePrice +
    UPGRADES.ticket_office.effectPerLevel * upgrades.ticket_office +
    BALANCE.bluePiste.ticketPerLevel * upgrades.blue_piste;
  for (const def of PISTES) price += def.ticketPerLevel * upgrades[def.upgrade];
  for (const def of LIFTS) if (def.upgrade && connectedLift(upgrades, def.upgrade)) price += def.ticketBonus;
  return price;
}

export function clampPriceFactor(factor: unknown): number {
  const p = BALANCE.pricing;
  if (typeof factor !== 'number' || !Number.isFinite(factor)) return p.defaultFactor;
  const stepped = Math.round(factor / p.step) * p.step;
  return Math.round(clamp(stepped, p.minFactor, p.maxFactor) * 100) / 100;
}

/** Ticket price actually charged (whole francs). */
export function ticketPrice(upgrades: UpgradeLevels, factor: number = BALANCE.pricing.defaultFactor): number {
  return Math.max(1, Math.round(referencePrice(upgrades) * clampPriceFactor(factor)));
}

/** Demand multiplier from the price: f^-e, steeper above and flatter below the reference price. */
export function priceDemandEffect(factor: number, elasticity: number): number {
  if (!(factor > 0)) return 1;
  const p = BALANCE.pricing;
  const kink = factor > 1 ? 1 + p.kink * (factor - 1) : p.discountResponse;
  return Math.exp(-elasticity * Math.log(factor) * kink);
}

/** Expected waiting time (minutes) at the lifts for a lift load ρ. */
export function waitMinutes(load: number): number {
  const w = BALANCE.wait;
  const excess = Math.max(0, load - w.knee);
  // pow(0, e) = 0 for e > 0: skip the expensive call when there is no excess.
  return Math.min(w.maxMinutes, w.minMinutes + w.scale * (excess > 0 ? Math.pow(excess, w.exponent) : 0));
}

function waitDeterrence(wait: number, sensitivity: number): number {
  const w = BALANCE.wait;
  return clamp(1 - sensitivity * Math.max(0, wait - w.deterFrom) * w.deterSlope, w.deterMin, 1);
}

/**
 * Satisfaction with diminishing returns near the top: every improvement still
 * counts, but 100 % is never reached by stacking upgrades alone.
 */
export function softCap(raw: number): number {
  const sat = BALANCE.satisfaction;
  const knee = sat.softKnee;
  if (raw <= knee) return clamp(raw, sat.min, sat.max);
  const room = sat.max - knee;
  return knee + room * (1 - Math.exp(-(raw - knee) / room));
}

/** Built levels that need staff (vehicles bring their own driver costs). */
function staffedLevels(upgrades: UpgradeLevels): number {
  let sum = 0;
  for (const id of UPGRADE_IDS) if (UPGRADES[id].kind !== 'vehicle') sum += upgrades[id];
  return sum;
}

/** Sum of upkeepPerLevel × level over the given upgrades. */
function upkeepOf(upgrades: UpgradeLevels, ids: readonly UpgradeId[]): number {
  let sum = 0;
  for (const id of ids) sum += UPGRADES[id].upkeepPerLevel * upgrades[id];
  return sum;
}

const NEW_LIFT_IDS: UpgradeId[] = ['larch_lift', 'express_lift', 'gondola'];
const NEW_PISTE_IDS: UpgradeId[] = ['larch_piste', 'red_piste', 'black_piste'];
const BUILDING_IDS: UpgradeId[] = [
  'restaurant',
  'mountain_hut',
  'panorama_restaurant',
  'guesthouse',
  'hotel',
  'rental',
  'ski_school',
  'souvenir_shop',
  'workshop',
  'vehicle_hall',
  'parking_garage',
  // Phase 06
  'bike_rental',
  'viewing_platform',
  'summer_toboggan',
  'hiking_trails',
  'bike_trails',
  'weather_station',
  'water_reservoir',
  'snowmaking_hp',
  'wind_protection',
  'avalanche_protection',
  'rescue_station',
];
const VEHICLE_IDS: UpgradeId[] = ['groomer_compact', 'groomer_winch', 'snowmobile', 'service_vehicle'];

/** Extra attraction of a guest group from Phase 04 pistes, lifts and buildings. */
function networkAttraction(upgrades: UpgradeLevels, segment: (typeof SEGMENT_IDS)[number]): number {
  const seg = SEGMENTS[segment];
  let a = 0;
  for (const def of PISTES) {
    const level = upgrades[def.upgrade];
    if (level > 0 && def.difficulty !== 'beginner') {
      a += seg.pisteAttraction[def.difficulty] * levelScale(level) + AREA_ATTRACTION_PER_PISTE_LEVEL * level;
    }
  }
  for (const def of LIFTS) if (def.upgrade && connectedLift(upgrades, def.upgrade)) a += def.attraction[segment] ?? 0;
  for (const def of BUILDINGS) a += (def.attraction[segment] ?? 0) * levelScale(upgrades[def.upgrade]);
  return a;
}

/**
 * How many guests use each building. Every guest eats at most once: meals
 * are split between summit, mountain and valley by the lifts the guests ride;
 * guests without a seat upstairs partly eat further down. Overnight guests
 * prefer the hotel, the rest stay in the guesthouse. Nothing exceeds the
 * capacity, so building income is always bounded.
 */
function buildingUsage(
  u: UpgradeLevels,
  visitorsBy: number[],
  mountainShare: number,
  summitShare: number,
  mods: EconomyModifiers,
  summerShare: number[] | null = null,
  indoor = 0,
): BuildingEconomy[] {
  // Phase 06: winter-only buildings serve the skiers, summer offers the summer
  // guests, year-round buildings everybody (with their summer use).
  const demandOf = (useOf: Record<(typeof SEGMENT_IDS)[number], number>, def?: BuildingDefinition) => {
    if (!summerShare) {
      if (def?.season === 'summer') return 0;
      return visitorsBy.reduce((s, v, k) => s + v * useOf[SEGMENT_IDS[k]], 0);
    }
    const season = def?.season ?? 'all';
    const summerUse = def?.summerUse ?? useOf;
    let sum = 0;
    for (let k = 0; k < visitorsBy.length; k++) {
      const id = SEGMENT_IDS[k];
      const sh = summerShare[k];
      const winter = season === 'summer' ? 0 : useOf[id] * (1 - sh);
      const summer = season === 'winter' ? 0 : summerUse[id] * sh;
      sum += visitorsBy[k] * (winter + summer);
    }
    return sum;
  };
  const capOf = (id: BuildingEconomy['id']) => {
    const def = BUILDING_BY_ID.get(id)!;
    const level = u[def.upgrade];
    // Staff and managers can raise the capacity of a building category (factor 1 by default).
    const staffed = def.revenue === 'gastronomy' ? mods.gastronomy : def.revenue === 'lodging' ? mods.lodging : mods.services;
    return level > 0 ? (def.capacity + def.perLevel * (level - 1)) * staffed : 0;
  };
  const result: BuildingEconomy[] = [];
  const push = (id: BuildingEconomy['id'], demand: number) => {
    const def = BUILDING_BY_ID.get(id)!;
    const level = u[def.upgrade];
    const capacity = capOf(id);
    const served = Math.min(demand, capacity);
    if (level > 0) result.push({ id, label: UPGRADES[def.upgrade].name, level, demand, capacity, served, revenuePerHour: 0 });
    return Math.max(0, demand - served);
  };

  // gastronomy (all restaurants share the same meal demand)
  const meals = demandOf(BUILDINGS[0].use, BUILDINGS[0]) * (indoor > 0 ? 1 + indoor : 1);
  const summit = meals * summitShare;
  const mountain = meals * Math.max(0, mountainShare - summitShare);
  const valley = meals * Math.max(0, 1 - mountainShare);
  const summitLeft = push('panorama_restaurant', summit);
  const mountainLeft = push('mountain_hut', mountain + summitLeft * MEAL_SPILL.summitToMountain);
  push('restaurant', valley + mountainLeft * MEAL_SPILL.mountainToValley);

  // lodging: hotel first, then the guesthouse
  const overnight = demandOf(BUILDING_BY_ID.get('hotel')!.use, BUILDING_BY_ID.get('hotel')) * (indoor > 0 ? 1 + indoor * 0.5 : 1);
  const hotelLeft = push('hotel', overnight);
  const guesthouseDemand = u.hotel > 0 ? hotelLeft : overnight;
  push('guesthouse', guesthouseDemand);

  // services
  for (const id of ['rental', 'ski_school', 'souvenir_shop', 'bike_rental', 'viewing_platform', 'summer_toboggan'] as const) {
    const def = BUILDING_BY_ID.get(id)!;
    if (u[def.upgrade] <= 0) continue;
    // The viewing platform stands on the summit: only guests who get up there.
    const reach = def.zone === 'summit' ? summitShare : 1;
    push(id, demandOf(def.use, def) * reach);
  }
  return result;
}

function fixedCosts(u: UpgradeLevels): LevelStatics['fixed'] {
  const c = BALANCE.costs;
  const tech = technicalCostFactor(u);
  return {
    staff: c.staffBase + c.staffPerLevel * staffedLevels(u),
    energy:
      (c.liftEnergyBase +
        UPGRADES.lift_capacity.upkeepPerLevel * u.lift_capacity +
        UPGRADES.chairlift.upkeepPerLevel * u.chairlift +
        upkeepOf(u, NEW_LIFT_IDS)) *
      tech,
    maintenance:
      (c.maintenanceBase +
        UPGRADES.ticket_office.upkeepPerLevel * u.ticket_office +
        UPGRADES.kiosk.upkeepPerLevel * u.kiosk +
        UPGRADES.parking.upkeepPerLevel * u.parking +
        UPGRADES.blue_piste.upkeepPerLevel * u.blue_piste +
        upkeepOf(u, NEW_PISTE_IDS)) *
      tech,
    buildings: upkeepOf(u, BUILDING_IDS),
    vehicles: upkeepOf(u, VEHICLE_IDS),
    // Phase 06: parts that stand still out of their season (standby costs).
    skiEnergy: (c.liftEnergyBase + UPGRADES.lift_capacity.upkeepPerLevel * u.lift_capacity) * tech,
    skiMaintenance: (UPGRADES.blue_piste.upkeepPerLevel * u.blue_piste + upkeepOf(u, NEW_PISTE_IDS)) * tech,
    skiBuildings: upkeepOf(u, SKI_BUILDING_IDS),
    summerBuildings: upkeepOf(u, SUMMER_COST_IDS),
  };
}

const SKI_BUILDING_IDS: UpgradeId[] = ['rental', 'ski_school'];
const SUMMER_COST_IDS: UpgradeId[] = ['bike_rental', 'summer_toboggan', 'hiking_trails', 'bike_trails'];
const SUMMER_OFFER_IDS: UpgradeId[] = ['hiking_trails', 'bike_trails', 'bike_rental', 'viewing_platform', 'summer_toboggan'];

/** Attraction of the summer offer for a guest group (lifts, offers, year-round buildings). */
function summerAttraction(u: UpgradeLevels, segment: (typeof SEGMENT_IDS)[number]): number {
  const prof = SUMMER_PROFILES[segment];
  let a = prof.base;
  if (u.chairlift > 0) a += prof.lifts.chairlift ?? 0;
  // Only lifts that run count: a new lift without its piste stands still (see liftCapacities).
  for (const def of LIFTS) if (def.upgrade && u[def.upgrade] > 0 && def.serves.some((p) => pisteOpen(u, p))) a += prof.lifts[def.id] ?? 0;
  for (const id of SUMMER_OFFER_IDS) a += (prof.offers[id] ?? 0) * levelScale(u[id]);
  for (const def of BUILDINGS) if (def.season !== 'winter' && !SUMMER_OFFER_IDS.includes(def.upgrade)) a += (def.attraction[segment] ?? 0) * levelScale(u[def.upgrade]);
  return a;
}

function pisteZones(u: UpgradeLevels): [number, number, number] {
  const zones: [number, number, number] = [0, 0, 0];
  for (const x of pisteList(u)) if (x.served) zones[PISTE_ZONE[x.id]] += x.capacity;
  return zones;
}

/** Everything in the economy that depends only on the built levels. */
interface LevelStatics {
  lifts: LiftCapacity[];
  parking: number;
  pistesCap: number;
  /** Parts of pistesCap, needed when staff changes the grooming power. */
  pisteBase: number;
  patrol: number;
  grooming: GroomingEconomy;
  fleet: FleetEconomy;
  network: number[];
  comfortNew: number;
  varietyNew: number;
  pisteList: PisteEconomy[];
  refPrice: number;
  /** Fixed cost parts per hour (before modifiers), same formulas as before. */
  fixed: {
    staff: number;
    energy: number;
    maintenance: number;
    buildings: number;
    vehicles: number;
    skiEnergy: number;
    skiMaintenance: number;
    skiBuildings: number;
    summerBuildings: number;
  };
  /** Phase 06: comfortable piste capacity per snow zone (served pistes). */
  pisteZoneBase: [number, number, number];
  /** Summer attraction per guest group. */
  summerAttr: number[];
  /** Trails: variety for summer satisfaction. */
  trailLevels: number;
}

/**
 * One-entry cache keyed on the level values (not the object: states are
 * mutated in place during a simulation run). Levels change rarely, while the
 * simulation evaluates the economy every simulated second – so this keeps
 * long offline calculations fast. Callers get fresh copies of mutable parts.
 */
let staticsKey: Float64Array | null = null;
let staticsValue: LevelStatics | null = null;

function levelStatics(u: UpgradeLevels): LevelStatics {
  if (staticsKey && staticsValue) {
    let same = true;
    for (let i = 0; i < UPGRADE_IDS.length; i++) {
      if (staticsKey[i] !== u[UPGRADE_IDS[i]]) {
        same = false;
        break;
      }
    }
    if (same) return staticsValue;
  }
  let comfortNew = 0;
  for (const def of LIFTS) if (def.upgrade && connectedLift(u, def.upgrade)) comfortNew += def.comfort;
  let varietyNew = 0;
  for (const def of PISTES) varietyNew += def.varietyPerLevel * u[def.upgrade];
  const value: LevelStatics = {
    lifts: liftCapacities(u),
    parking: parkingCapacity(u),
    pistesCap: pisteCapacity(u),
    pisteBase: pisteList(u).reduce((s, x) => s + (x.served ? x.capacity : 0), 0),
    patrol: 1 + UPGRADES.snowmobile.effectPerLevel * u.snowmobile,
    grooming: groomingOf(u),
    fleet: fleetOf(u),
    network: SEGMENT_IDS.map((id) => networkAttraction(u, id)),
    comfortNew,
    varietyNew,
    pisteList: pisteList(u),
    refPrice: referencePrice(u),
    fixed: fixedCosts(u),
    pisteZoneBase: pisteZones(u),
    summerAttr: SEGMENT_IDS.map((id) => summerAttraction(u, id)),
    trailLevels: u.hiking_trails + u.bike_trails,
  };
  const key = new Float64Array(UPGRADE_IDS.length);
  for (let i = 0; i < UPGRADE_IDS.length; i++) key[i] = u[UPGRADE_IDS[i]];
  staticsKey = key;
  staticsValue = value;
  return value;
}

export type EconomyInput = Pick<GameState, 'upgrades' | 'reputation' | 'snowDepth' | 'simTime'> & {
  pricing?: GameState['pricing'];
  /** Phase 06: snow per zone (valley, mountain, summit). Without it all pistes are open. */
  world?: { snow: readonly number[] };
};

/**
 * Instantaneous economy for a state. Pure function – the same code drives the
 * live simulation, offline progress, forecasts and the explanations in the UI.
 *
 * Flow of guests (each guest is counted exactly once):
 *   market → demand per group (offer, reputation, marketing, snow, price)
 *          → waiting time deters some of them
 *          → car guests need a parking spot (bus/train guests do not)
 *          → the lifts transport at most their capacity
 *          → transported guests pay (ticket, kiosk, parking) and form opinions.
 *
 * Phase 06: `cond` are the conditions of the game day (season, weather,
 * events, see world.ts). Every group either skis or does summer activities
 * (in spring and autumn partly both) – the same market, never counted twice.
 * With NEUTRAL_CONDITIONS and without `world` the result is exactly that of
 * 0.5.0 (constant winter).
 */
export function computeEconomy(state: EconomyInput, mods: EconomyModifiers = NO_MODIFIERS, cond: Conditions = NEUTRAL_CONDITIONS): Economy {
  const u = state.upgrades;
  const sat = BALANCE.satisfaction;
  const factor = clampPriceFactor(state.pricing?.ticketFactor ?? BALANCE.pricing.defaultFactor);
  const neutral = cond === NEUTRAL_CONDITIONS;

  const st = levelStatics(u);
  const lifts = st.lifts.map((l) => ({ ...l }));

  // Pistes open by snow and danger level (Phase 06): share of the piste capacity.
  let pisteAvail = 1;
  // Share that has snow but is closed for safety (the status line names the cause).
  let pisteSafetyClosed = 0;
  if (state.world) {
    const zs = state.world.snow;
    const zb = st.pisteZoneBase;
    const total = zb[0] + zb[1] + zb[2];
    if (total > 0) {
      pisteAvail =
        (zb[0] * zoneOpen(zs[0]) * cond.hazardOpen[0] + zb[1] * zoneOpen(zs[1]) * cond.hazardOpen[1] + zb[2] * zoneOpen(zs[2]) * cond.hazardOpen[2]) / total;
      const bySnow = (zb[0] * zoneOpen(zs[0]) + zb[1] * zoneOpen(zs[1]) + zb[2] * zoneOpen(zs[2])) / total;
      pisteSafetyClosed = Math.max(0, bySnow - pisteAvail);
    }
  }
  const skiRun = cond.skiOperation > 0 && pisteAvail > 0.05 ? 1 : 0;
  let liftAvailability = 1;
  if (!neutral) {
    // Wind and storm; the T-bar only runs for skiers. Mountain lifts also carry summer guests.
    for (const l of lifts) {
      const run = l.id === 'tbar' ? skiRun : skiRun > 0 || (cond.summer > 0 && summerLift(l.id)) ? 1 : 0;
      l.capacity *= cond.lift[l.id] * run;
    }
    let nominal = 0;
    let running = 0;
    for (let i = 0; i < lifts.length; i++) {
      nominal += st.lifts[i].capacity;
      running += lifts[i].capacity;
    }
    liftAvailability = nominal > 0 ? running / nominal : 1;
    if (cond.summerValley > 0) {
      lifts.push({ id: 'trails', label: 'Wege & Rodelbahn (Sommer)', capacity: cond.summerValley, builtCapacity: cond.summerValley, connected: true, usage: 0 });
    }
  }
  const lift = lifts.reduce((sum, l) => sum + l.capacity, 0) * mods.liftCapacity;
  const parking = st.parking;
  const grooming = { ...st.grooming };
  let pistesCap = st.pistesCap;
  if (mods.grooming !== 1 || mods.pisteCapacity !== 1) {
    // More drivers or a piste manager: more grooming power → better coverage.
    grooming.power = st.grooming.power * mods.grooming;
    grooming.coverage = grooming.need > 0 ? Math.min(1, grooming.power / grooming.need) : 1;
    const groomed = 1 + BALANCE.piste.groomingBonusPerLevel * u.piste_grooming * grooming.coverage;
    pistesCap = st.pisteBase * groomed * st.patrol * mods.pisteCapacity;
  }
  if (pisteAvail !== 1) pistesCap *= pisteAvail;
  const fleet = { ...st.fleet };

  const baseQuality = snowQuality(state.snowDepth);
  const quality =
    mods.snowQuality !== 0 || cond.snowBonus !== 0 ? Math.min(1, baseQuality + mods.snowQuality + cond.snowBonus) : baseQuality;
  const reputationFactor =
    BALANCE.reputationDemandBase + (clamp(state.reputation, 0, 100) / 100) * BALANCE.reputationDemandScale;
  const chair = u.chairlift > 0 ? 1 : 0;
  const skiFactor = neutral ? 1 : cond.ski * pisteAvail * skiRun;
  const event = 1 + cond.eventDemand;

  // 1) potential demand per group (no waiting yet): skiers + summer guests
  const summerShare: number[] = new Array(SEGMENT_IDS.length).fill(0);
  const potential = SEGMENT_IDS.map((id, k) => {
    const seg = SEGMENTS[id];
    const attraction =
      seg.baseAttraction + seg.chairliftAttraction * chair + seg.bluePisteAttraction * u.blue_piste + st.network[k];
    const marketing = 1 + UPGRADES.marketing.effectPerLevel * u.marketing * seg.marketingReach;
    const snow = 1 - seg.snowSensitivity * (1 - quality);
    const price = priceDemandEffect(factor, seg.elasticity);
    let demand = BALANCE.baseDemand * seg.share * reputationFactor * marketing * snow * attraction * price * mods.demand;
    if (!neutral) {
      demand *= skiFactor * event;
      if (cond.summer > 0) {
        const prof = SUMMER_PROFILES[id];
        const summer =
          BALANCE.baseDemand *
          seg.share *
          prof.market *
          SUMMER.marketScale *
          reputationFactor *
          marketing *
          st.summerAttr[k] *
          priceDemandEffect(factor, prof.elasticity) *
          mods.demand *
          cond.summer *
          event;
        const total = demand + summer;
        summerShare[k] = total > 0 ? summer / total : 0;
        demand = total;
      }
    }
    return { id, attraction, price, demand };
  });
  const potentialDemand = potential.reduce((s, p) => s + p.demand, 0);
  // Phase 06: a skier does laps all day, a summer guest rides up (and down)
  // once or twice – summer guests use only part of a skier's lift rides, so
  // the same lifts carry more of them. The shown capacity stays unchanged.
  let rides = lift;
  if (cond.summer > 0 && potentialDemand > 0) {
    let summerDemand = 0;
    for (let k = 0; k < potential.length; k++) summerDemand += potential[k].demand * summerShare[k];
    rides = lift / (1 - (summerDemand / potentialDemand) * (1 - SUMMER.liftRides));
  }

  // 2) waiting time ⇄ demand (damped fixed point, deterministic)
  // Same arithmetic as a map/reduce per iteration, but on two reused arrays.
  const nSeg = potential.length;
  let wait = waitMinutes(potentialDemand / Math.max(1, rides));
  const demands: number[] = potential.map((p) => p.demand);
  const arrivalsBy: number[] = demands.slice();
  let parkingFactor = 1;
  for (let i = 0; i < 8; i++) {
    let carDemand = 0;
    for (let k = 0; k < nSeg; k++) {
      demands[k] = potential[k].demand * waitDeterrence(wait, SEG_WAIT_SENSITIVITY[k]);
      carDemand += demands[k] * SEG_CAR_SHARE[k];
    }
    parkingFactor = carDemand > parking ? parking / carDemand : 1;
    let arrivals = 0;
    for (let k = 0; k < nSeg; k++) {
      const car = SEG_CAR_SHARE[k];
      arrivalsBy[k] = demands[k] * (1 - car + car * parkingFactor);
      arrivals += arrivalsBy[k];
    }
    const next = waitMinutes(arrivals / Math.max(1, rides));
    if (Math.abs(next - wait) < 1e-4) {
      wait = next;
      break;
    }
    wait = wait + (next - wait) * 0.5;
  }

  const demand = demands.reduce((s, d) => s + d, 0);
  const arrivals = arrivalsBy.reduce((s, a) => s + a, 0);
  const liftFactor = arrivals > rides ? rides / arrivals : 1;
  const visitorsBy = arrivalsBy.map((a) => a * liftFactor);
  const visitorsPerHour = visitorsBy.reduce((s, v) => s + v, 0);
  const lostAtParking = demand - arrivals;
  const lostAtLift = arrivals - visitorsPerHour;
  // Guests who stayed home because of the expected queues – a lift problem too.
  const lostToWaiting = Math.max(0, potentialDemand - demand);
  let summerVisitors = 0;
  if (cond.summer > 0) for (let k = 0; k < nSeg; k++) summerVisitors += visitorsBy[k] * summerShare[k];
  const skiVisitors = visitorsPerHour - summerVisitors;

  const carShare = demand > 0 ? demands.reduce((s, d, k) => s + d * SEGMENTS[SEGMENT_IDS[k]].carShare, 0) / demand : 0.7;
  const carGuestsPerHour = visitorsBy.reduce((s, v, k) => s + v * SEGMENTS[SEGMENT_IDS[k]].carShare, 0);
  // Guests by bus/train never need a parking spot: the parking lot limits
  // only the car guests of today's mix.
  const nonCarDemand = demands.reduce((s, d, k) => s + d * (1 - SEGMENTS[SEGMENT_IDS[k]].carShare), 0);
  const capacity = Math.min(rides, parking + nonCarDemand);

  // The bottleneck is the stage that turns away the most guests. Small losses
  // (< 2 % of the potential) do not count: then demand is the limit.
  let bottleneck: Bottleneck = 'demand';
  const liftLoss = lostAtLift + lostToWaiting;
  const threshold = Math.max(0.5, potentialDemand * 0.02);
  if (lostAtParking > threshold || liftLoss > threshold) bottleneck = liftLoss >= lostAtParking ? 'lift' : 'parking';

  // 3) satisfaction per group
  const p = BALANCE.piste;
  const pisteLoad = pistesCap > 0 ? skiVisitors / pistesCap : 0;
  const crowding = Math.min(p.crowdingMax, Math.max(0, pisteLoad - 1) * p.crowdingSlope);
  const pr = BALANCE.pricing;
  const w = BALANCE.wait;
  const waitBase = Math.max(0, wait - w.satisfactionFrom) * w.satisfactionSlope;

  const price = ticketPrice(u, factor);
  const fee = parkingFee(u);
  const kioskBase = UPGRADES.kiosk.effectPerLevel * u.kiosk;

  // Lifts: allocate the transported guests (for display and meals – each
  // guest is counted once). Beginners and part of the families stay on the
  // valley T-bar, the others ride the mountain lifts; whatever one side
  // cannot carry moves to the other. Within a side guests spread by capacity.
  // So a bigger T-bar never pulls guests off the mountain while the mountain
  // lifts have room. Mountain riders eat on the mountain. In summer the
  // trails and the toboggan run take the place of the T-bar in the valley.
  let tbarCap = 0;
  let mountainCap = 0;
  for (const l of lifts) {
    if (l.id === 'tbar' || l.id === 'trails') tbarCap += l.capacity;
    else mountainCap += l.capacity;
  }
  const valleyWant =
    mountainCap > 0
      ? visitorsBy.reduce((s, v, k) => {
          const id = SEGMENT_IDS[k];
          const ski = SEGMENTS[id].valleyShare;
          return s + v * (summerShare[k] > 0 ? ski + (SUMMER_PROFILES[id].valleyShare - ski) * summerShare[k] : ski);
        }, 0)
      : visitorsPerHour;
  let valleyUse = Math.min(tbarCap, valleyWant);
  let mountainUse = Math.min(mountainCap, visitorsPerHour - valleyUse);
  valleyUse = Math.min(tbarCap, visitorsPerHour - mountainUse);
  mountainUse = Math.max(0, visitorsPerHour - valleyUse);
  let mountainShare = 0;
  let summitShare = 0;
  for (const l of lifts) {
    const valleySide = l.id === 'tbar' || l.id === 'trails';
    const side = valleySide ? valleyUse : mountainUse;
    const sideCap = valleySide ? tbarCap : mountainCap;
    l.usage = sideCap > 0 ? side * (l.capacity / sideCap) : 0;
    const share = visitorsPerHour > 0 ? l.usage / visitorsPerHour : 0;
    const def = LIFT_BY_ID.get(l.id);
    if (l.id === 'chairlift' || def?.mountain) mountainShare += share;
    if (def?.summit) summitShare += share;
  }

  // Buildings: guests use them once per visit, limited by capacity.
  const buildings = buildingUsage(u, visitorsBy, mountainShare, summitShare, mods, cond.summer > 0 ? summerShare : null, cond.indoor);
  // Coverage per building, aligned with BUILDINGS (undefined = not built).
  const coverage: (number | undefined)[] = new Array(BUILDINGS.length).fill(undefined);
  for (const b of buildings) coverage[BUILDING_INDEX.get(b.id)!] = b.demand > 0 ? b.served / b.demand : 0;
  const comfortNew = st.comfortNew;
  const varietyNew = st.varietyNew;
  const patrol = Math.min(0.04, FLEET.snowmobileSatisfaction * u.snowmobile);
  const weatherMood = cond.satisfaction + cond.eventSatisfaction;

  const segments: SegmentEconomy[] = SEGMENT_IDS.map((id, k) => {
    const seg = SEGMENTS[id];
    const priceMood =
      factor > 1 ? -(factor - 1) * pr.satisfactionPenalty * seg.priceSensitivity : (1 - factor) * pr.satisfactionBonus;
    let services = 0;
    for (let j = 0; j < BUILDINGS.length; j++) {
      const cov = coverage[j];
      if (cov !== undefined) services += BUILDINGS[j].satisfaction * cov * Math.min(1, BUILDINGS[j].use[id] * 4);
    }
    const waitMood = Math.min(w.satisfactionMax, waitBase * seg.waitSensitivity);
    let satisfaction = softCap(
      sat.base +
        seg.baseSatisfaction +
        seg.groomingWeight * u.piste_grooming * grooming.coverage +
        services +
        seg.comfortWeight * comfortNew +
        seg.varietyWeight * varietyNew +
        patrol +
        sat.snowWeight * (quality - 0.5) +
        Math.min(0.2, sat.kioskPerLevel * u.kiosk * seg.kioskFactor) +
        seg.varietyWeight * BALANCE.bluePiste.satisfactionPerLevel * u.blue_piste +
        seg.comfortWeight * BALANCE.chairlift.satisfaction * chair +
        sat.ticketOfficePerLevel * u.ticket_office -
        waitMood -
        crowding +
        priceMood +
        mods.satisfaction +
        weatherMood,
    );
    const share = summerShare[k];
    if (share > 0) {
      // Summer guests judge paths, offers, services, waiting, price and weather (no snow, no pistes).
      const summer = softCap(
        sat.base +
          SUMMER.baseSatisfaction +
          services +
          seg.comfortWeight * comfortNew +
          SUMMER.trailSatisfaction * st.trailLevels +
          Math.min(0.2, sat.kioskPerLevel * u.kiosk * seg.kioskFactor) -
          waitMood +
          priceMood +
          mods.satisfaction +
          weatherMood,
      );
      satisfaction = satisfaction + (summer - satisfaction) * share;
    }
    const spend = BALANCE.spendBase + BALANCE.spendScale * satisfaction;
    const kiosk = kioskBase * seg.kioskFactor * spend;
    const ticket = share > 0 ? price * (1 - share + share * SUMMER.ticketShare * (1 - SUMMER_PROFILES[id].valleyShare)) : price;
    return {
      id,
      label: share > 0.5 ? SUMMER_PROFILES[id].label : seg.label,
      demand: demands[k],
      visitors: visitorsBy[k],
      satisfaction,
      revenuePerGuest: ticket + kiosk + fee * seg.carShare,
      priceEffect: potential[k].price,
      waitEffect: waitDeterrence(wait, seg.waitSensitivity),
      attraction: potential[k].attraction,
    };
  });

  // Weighted by transported guests (who form the opinion); by demand if nobody comes.
  const weightOf = (s: SegmentEconomy) => (visitorsPerHour > 1e-6 ? s.visitors : s.demand + 1e-9);
  const weightSum = segments.reduce((s, x) => s + weightOf(x), 0);
  const satisfaction = segments.reduce((s, x) => s + x.satisfaction * weightOf(x), 0) / weightSum;

  // Summer guests in the valley need no lift ticket; on the mountain they pay the summer ticket.
  let ticketRevenue = visitorsPerHour * price;
  if (cond.summer > 0) {
    ticketRevenue = 0;
    for (let k = 0; k < nSeg; k++) {
      const sh = summerShare[k];
      ticketRevenue += visitorsBy[k] * price * (1 - sh + sh * SUMMER.ticketShare * (1 - SUMMER_PROFILES[SEGMENT_IDS[k]].valleyShare));
    }
  }
  const kioskRevenue = segments.reduce((s, x, k) => s + x.visitors * kioskBase * SEGMENTS[SEGMENT_IDS[k]].kioskFactor * (BALANCE.spendBase + BALANCE.spendScale * x.satisfaction), 0);
  const parkingRevenue = carGuestsPerHour * fee;
  const spendFactor = BALANCE.spendBase + BALANCE.spendScale * satisfaction;
  const byRevenue = { gastronomy: 0, lodging: 0, services: 0 };
  let buildingGoods = 0;
  for (const b of buildings) {
    const def = BUILDING_BY_ID.get(b.id)!;
    b.revenuePerHour = b.served * def.price * (def.spendScaled ? spendFactor : 1);
    byRevenue[def.revenue] += b.revenuePerHour;
    buildingGoods += b.revenuePerHour * def.goodsShare;
  }
  const revenue: RevenueItem[] = [
    { id: 'tickets', label: cond.summer > 0 && summerVisitors > skiVisitors ? 'Bergbahn-Tickets' : 'Skipässe', perHour: ticketRevenue },
    { id: 'kiosk', label: 'Kiosk', perHour: kioskRevenue },
    { id: 'parking', label: 'Parkgebühren', perHour: parkingRevenue },
    { id: 'gastronomy', label: 'Gastronomie', perHour: byRevenue.gastronomy },
    { id: 'lodging', label: 'Übernachtungen', perHour: byRevenue.lodging },
    { id: 'services', label: 'Verleih, Schule & Angebote', perHour: byRevenue.services },
  ];
  if (cond.eventRevenue > 0) revenue.push({ id: 'events', label: 'Veranstaltungen', perHour: visitorsPerHour * cond.eventRevenue });
  const grossPerHour = revenue.reduce((sum, r) => sum + r.perHour, 0);

  // 4) costs – fixed parts depend on what is built, variable parts on guests
  const c = BALANCE.costs;
  const m = mods.costs;
  const item = (id: CostItem['id'], label: string, fixed: number, variable: number): CostItem => ({
    id,
    label,
    perHour: (fixed + variable) * m,
    variablePerHour: variable * m,
  });
  const fx = st.fixed;
  let staffFixed = fx.staff;
  let energyFixed = fx.energy;
  let maintenanceFixed = fx.maintenance;
  let buildingsFixed = fx.buildings;
  let groomingCost = UPGRADES.piste_grooming.upkeepPerLevel * u.piste_grooming;
  let snowmakingCost = UPGRADES.snowmaking.upkeepPerLevel * u.snowmaking * mods.snowmaking;
  let energyFactor = mods.energy;
  if (!neutral) {
    // Out of season, ski facilities and summer offers stand still: standby costs only.
    // Pistes closed for lack of snow or danger count like the off-season for their share.
    const idle = 1 - STANDBY_COST_SHARE;
    const skiIdle = 1 - skiRun * pisteAvail;
    if (skiIdle > 0) {
      energyFixed -= fx.skiEnergy * idle * skiIdle;
      maintenanceFixed -= fx.skiMaintenance * idle * skiIdle;
      buildingsFixed -= fx.skiBuildings * idle * skiIdle;
      groomingCost *= 1 - idle * skiIdle;
      // Without a summer lift (only the T-bar) the lift staff has nothing to run either.
      if (cond.summer <= 0 || !st.lifts.some((l) => l.id !== 'tbar' && summerLift(l.id)))
        staffFixed *= 1 - (1 - STANDBY_COST_SHARE) * 0.5 * skiIdle;
    }
    if (cond.summer <= 0) buildingsFixed -= fx.summerBuildings * idle;
    const machines = machineShare(state.world, cond);
    snowmakingCost *= SNOW.idleCostShare + (1 - SNOW.idleCostShare) * machines;
    energyFactor *= cond.energy;
  }
  const costs: CostItem[] = [
    // Basic staff is part of the facilities; mods.payroll adds additional staff and managers.
    item('staff', 'Personal', staffFixed + mods.payroll, c.staffPerGuest * visitorsPerHour),
    item('energy', 'Strom Lifte', energyFixed * energyFactor, c.energyPerGuest * visitorsPerHour * energyFactor),
    item('maintenance', 'Wartung & Unterhalt', maintenanceFixed * mods.maintenance, 0),
    item('snowmaking', 'Beschneiung', snowmakingCost, 0),
    item('grooming', 'Pistenpräparation', groomingCost, 0),
    item('marketing', 'Marketing', UPGRADES.marketing.upkeepPerLevel * u.marketing, 0),
    item('goods', 'Warenaufwand', 0, (kioskRevenue * c.goodsShare + buildingGoods) * mods.goods),
    item('buildings', 'Betrieb Gebäude', buildingsFixed, 0),
    item('vehicles', 'Fuhrpark', fx.vehicles * mods.vehicles, 0),
  ];
  const costsPerHour = costs.reduce((sum, x) => sum + x.perHour, 0);
  const variableCostsPerHour = costs.reduce((sum, x) => sum + x.variablePerHour, 0);

  const kioskSpend = visitorsPerHour > 0 ? kioskRevenue / visitorsPerHour : kioskBase;
  const pisteListResult = st.pisteList.map((x) => ({ ...x }));
  const stay = segments.reduce((s, x, k) => s + x.visitors * SEGMENTS[SEGMENT_IDS[k]].stayHours, 0);

  return {
    liftCapacity: lift,
    lifts,
    pistes: pisteListResult.length,
    pisteList: pisteListResult,
    buildings,
    grooming,
    fleet,
    mountainShare,
    pisteCapacity: pistesCap,
    pisteLoad,
    parkingCapacity: parking,
    carGuestsPerHour,
    carShare,
    capacity,
    potentialDemand,
    demand,
    arrivals,
    visitorsPerHour,
    lostAtParking,
    lostAtLift,
    lostToWaiting,
    utilization: capacity > 0 ? visitorsPerHour / capacity : 0,
    liftLoad: rides > 0 ? arrivals / rides : 0,
    waitMinutes: wait,
    bottleneck,
    referencePrice: st.refPrice,
    priceFactor: factor,
    ticketPrice: price,
    kioskSpend,
    parkingFee: fee,
    spendFactor,
    revenuePerVisitor: visitorsPerHour > 0 ? grossPerHour / visitorsPerHour : price + kioskBase,
    revenue,
    costs,
    grossPerHour,
    costsPerHour,
    variableCostsPerHour,
    netPerHour: grossPerHour - costsPerHour,
    snowTarget: snowTarget(state.simTime, u),
    snowQuality: quality,
    satisfaction,
    reputationTarget: satisfaction * 100,
    skiersOnSlope: stay,
    segments,
    summerVisitors,
    pisteAvailability: pisteAvail,
    pisteSafetyClosed,
    liftAvailability,
  };
}

/**
 * Long-term economy at a fixed set of conditions: reputation settled (fixed
 * point). Without conditions: snow at its long-term average (0.5.0).
 */
function steadyAt(mods: EconomyModifiers, cond: Conditions, base: EconomyInput, startReputation: number): Economy {
  // Fixed point reputation = target(reputation). The target depends only
  // weakly and smoothly on the reputation, so secant steps on
  // g(r) = target(r) − r converge in a few evaluations; a damped step is
  // the fallback when the secant is not usable. Deterministic.
  const input: EconomyInput = { ...base, reputation: clamp(startReputation, 0, 100) };
  let r0 = input.reputation;
  let eco = computeEconomy(input, mods, cond);
  let g0 = eco.reputationTarget - r0;
  if (Math.abs(g0) < 0.01) return eco;
  let r1 = clamp(r0 + g0, 0, 100);
  for (let i = 0; i < 40; i++) {
    input.reputation = r1;
    eco = computeEconomy(input, mods, cond);
    const g1 = eco.reputationTarget - r1;
    if (Math.abs(g1) < 0.01) break;
    const slope = (g1 - g0) / (r1 - r0);
    const next = Number.isFinite(slope) && slope < -0.05 ? r1 - g1 / slope : r1 + g1 * 0.5;
    r0 = r1;
    g0 = g1;
    r1 = clamp(next, 0, 100);
    if (r1 === r0) break;
  }
  return eco;
}

/**
 * Long-term economy over a whole year (Phase 06): the steady economy of the
 * four season references (climate means of weather, snow and demand, see
 * world.ts → seasonReferences), weighted by their share of the year. Used for
 * every forecast (upgrades, price, autopilot) so the numbers neither jump
 * with the weather nor ignore the seasons. Lists (lifts, pistes, buildings)
 * come from the winter reference; all money, guest and satisfaction figures
 * are annual means.
 */
export function computeSteadyEconomy(state: EconomyInput, mods: EconomyModifiers = NO_MODIFIERS): Economy {
  return computeAnnualEconomy(state, mods, true);
}

/**
 * Annual mean of the economy over the four season references. `settle`:
 * reputation at its fixed point per season (forecasts); otherwise at the
 * given reputation (quick ranking of many alternatives, see estimateAt).
 */
export function computeAnnualEconomy(state: EconomyInput, mods: EconomyModifiers = NO_MODIFIERS, settle = true): Economy {
  const setup = annualSetup(state.upgrades, mods);
  const results: Economy[] = [];
  let reputation = state.reputation;
  for (let i = 0; i < setup.conds.length; i++) {
    const base: EconomyInput = { upgrades: state.upgrades, pricing: state.pricing, reputation, simTime: state.simTime, snowDepth: setup.depth[i], world: setup.world[i] };
    const eco = settle ? steadyAt(mods, setup.conds[i], base, reputation) : computeEconomy(base, mods, setup.conds[i]);
    if (settle) reputation = eco.reputationTarget;
    results.push(eco);
  }
  return withNominalLifts(averageEconomies(results, setup.weights), state.upgrades, mods);
}

/**
 * Forecasts show the built lift capacity (what the player buys); how much of
 * it runs over the year – wind, storm, season – is `liftAvailability`.
 */
function withNominalLifts(eco: Economy, u: UpgradeLevels, mods: EconomyModifiers): Economy {
  const st = levelStatics(u);
  let total = 0;
  eco.lifts = eco.lifts.filter((l) => l.id !== 'trails');
  for (const l of eco.lifts) {
    const built = st.lifts.find((x) => x.id === l.id);
    if (built) l.capacity = built.capacity;
    total += l.capacity;
  }
  eco.liftCapacity = total * mods.liftCapacity;
  return eco;
}

/**
 * Quick annual estimate at a fixed reputation with two evaluations: winter
 * and summer, the shoulder seasons split between them. Only for ranking many
 * alternatives (autopilot); decisions use computeSteadyEconomy.
 */
export function computeQuickAnnualEconomy(state: EconomyInput, mods: EconomyModifiers = NO_MODIFIERS): Economy {
  const setup = annualSetup(state.upgrades, mods);
  const at = (i: number) =>
    computeEconomy({ upgrades: state.upgrades, pricing: state.pricing, reputation: state.reputation, simTime: state.simTime, snowDepth: setup.depth[i], world: setup.world[i] }, mods, setup.conds[i]);
  const w = setup.weights;
  const shoulder = (w[1] + w[3]) / 2;
  return withNominalLifts(averageEconomies([at(0), at(2)], [w[0] + shoulder, w[2] + shoulder]), state.upgrades, mods);
}

interface AnnualSetup {
  conds: Conditions[];
  depth: number[];
  world: { snow: readonly number[] }[];
  weights: number[];
}

const setups = new Map<string, AnnualSetup>();

/** Season conditions and snow of the forecasts – the same for every price and reputation (one-entry cache). */
function annualSetup(u: UpgradeLevels, mods: EconomyModifiers): AnnualSetup {
  const key = `${u.snowmaking}|${u.hiking_trails}|${u.summer_toboggan}|${u.weather_station}|${u.water_reservoir}|${u.snowmaking_hp}|${u.wind_protection}|${u.avalanche_protection}|${u.rescue_station}|${mods.snowmakingEffect}|${mods.windSensitivity}|${mods.seasonDemand}`;
  const hit = setups.get(key);
  if (hit) return hit;
  const refs = seasonReferences();
  const value: AnnualSetup = { conds: [], depth: [], world: [], weights: [] };
  for (const ref of refs) {
    const snow = referenceSnow(ref.season, u, mods);
    value.conds.push(buildConditions(ref.moments, u, mods, null));
    value.depth.push(effectiveSnow(snow));
    value.world.push({ snow });
    value.weights.push(ref.weight);
  }
  if (setups.size >= 64) setups.clear();
  setups.set(key, value);
  return value;
}

/** 0.5.0 forecast: constant winter, snow at its long-term average. */
export function computeWinterSteadyEconomy(state: EconomyInput, mods: EconomyModifiers = NO_MODIFIERS): Economy {
  const base = { ...state, snowDepth: averageSnowDepth(state.upgrades) };
  delete (base as { world?: unknown }).world;
  return steadyAt(mods, NEUTRAL_CONDITIONS, base, state.reputation);
}

const AVERAGED: (keyof Economy)[] = [
  'potentialDemand',
  'demand',
  'arrivals',
  'visitorsPerHour',
  'lostAtParking',
  'lostAtLift',
  'lostToWaiting',
  'carGuestsPerHour',
  'grossPerHour',
  'costsPerHour',
  'variableCostsPerHour',
  'netPerHour',
  'satisfaction',
  'reputationTarget',
  'skiersOnSlope',
  'summerVisitors',
  'snowQuality',
  'waitMinutes',
  'utilization',
  'liftLoad',
  'pisteLoad',
  'pisteAvailability',
  'pisteSafetyClosed',
  'liftAvailability',
];

/** Weighted mean of economies with the same built levels (lists from the first, the main season). */
function averageEconomies(list: Economy[], weights: number[]): Economy {
  const sum = weights.reduce((s, x) => s + x, 0);
  const ws = weights.map((x) => x / sum);
  const first = list[0];
  const out: Economy = {
    ...first,
    revenue: first.revenue.map((r) => ({ ...r, perHour: 0 })),
    costs: first.costs.map((c) => ({ ...c, perHour: 0, variablePerHour: 0 })),
    segments: first.segments.map((x) => ({ ...x, demand: 0, visitors: 0, satisfaction: 0 })),
    buildings: first.buildings.map((b) => ({ ...b, demand: 0, served: 0, revenuePerHour: 0 })),
  };
  const o = out as unknown as Record<string, number>;
  for (const key of AVERAGED) o[key] = 0;
  list.forEach((e, i) => {
    const wgt = ws[i];
    const r = e as unknown as Record<string, number>;
    for (const key of AVERAGED) o[key] += r[key] * wgt;
    for (const rev of e.revenue) {
      const target = out.revenue.find((x) => x.id === rev.id);
      if (target) target.perHour += rev.perHour * wgt;
      else out.revenue.push({ ...rev, perHour: rev.perHour * wgt });
    }
    e.costs.forEach((c, j) => {
      out.costs[j].perHour += c.perHour * wgt;
      out.costs[j].variablePerHour += c.variablePerHour * wgt;
    });
    e.segments.forEach((x, j) => {
      out.segments[j].demand += x.demand * wgt;
      out.segments[j].visitors += x.visitors * wgt;
      out.segments[j].satisfaction += x.satisfaction * wgt;
    });
    e.buildings.forEach((b, j) => {
      const t = out.buildings[j];
      if (t && t.id === b.id) {
        t.demand += b.demand * wgt;
        t.served += b.served * wgt;
        t.revenuePerHour += b.revenuePerHour * wgt;
      }
    });
  });
  out.revenuePerVisitor = out.visitorsPerHour > 0 ? out.grossPerHour / out.visitorsPerHour : first.revenuePerVisitor;
  out.spendFactor = BALANCE.spendBase + BALANCE.spendScale * out.satisfaction;
  return out;
}
