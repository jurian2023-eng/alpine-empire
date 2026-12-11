import { BALANCE } from './config/balance';
import { SEGMENT_IDS, SEGMENTS } from './config/guests';
import { AREA_ATTRACTION_PER_PISTE_LEVEL, BASE_GROOMING_NEED, BUILDINGS, FLEET, levelScale, LIFTS, MEAL_SPILL, PISTES, TECHNICAL } from './config/resort';
import { UPGRADES } from './config/upgrades';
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
): BuildingEconomy[] {
  const demandOf = (useOf: Record<(typeof SEGMENT_IDS)[number], number>) =>
    visitorsBy.reduce((s, v, k) => s + v * useOf[SEGMENT_IDS[k]], 0);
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
  const meals = demandOf(BUILDINGS[0].use);
  const summit = meals * summitShare;
  const mountain = meals * Math.max(0, mountainShare - summitShare);
  const valley = meals * Math.max(0, 1 - mountainShare);
  const summitLeft = push('panorama_restaurant', summit);
  const mountainLeft = push('mountain_hut', mountain + summitLeft * MEAL_SPILL.summitToMountain);
  push('restaurant', valley + mountainLeft * MEAL_SPILL.mountainToValley);

  // lodging: hotel first, then the guesthouse
  const overnight = demandOf(BUILDING_BY_ID.get('hotel')!.use);
  const hotelLeft = push('hotel', overnight);
  const guesthouseDemand = u.hotel > 0 ? hotelLeft : overnight;
  push('guesthouse', guesthouseDemand);

  // services
  for (const id of ['rental', 'ski_school', 'souvenir_shop'] as const) {
    push(id, demandOf(BUILDING_BY_ID.get(id)!.use));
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
  };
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
  fixed: { staff: number; energy: number; maintenance: number; buildings: number; vehicles: number };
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
  };
  const key = new Float64Array(UPGRADE_IDS.length);
  for (let i = 0; i < UPGRADE_IDS.length; i++) key[i] = u[UPGRADE_IDS[i]];
  staticsKey = key;
  staticsValue = value;
  return value;
}

export type EconomyInput = Pick<GameState, 'upgrades' | 'reputation' | 'snowDepth' | 'simTime'> & {
  pricing?: GameState['pricing'];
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
 */
export function computeEconomy(state: EconomyInput, mods: EconomyModifiers = NO_MODIFIERS): Economy {
  const u = state.upgrades;
  const sat = BALANCE.satisfaction;
  const factor = clampPriceFactor(state.pricing?.ticketFactor ?? BALANCE.pricing.defaultFactor);

  const st = levelStatics(u);
  const lifts = st.lifts.map((l) => ({ ...l }));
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
  const fleet = { ...st.fleet };

  const baseQuality = snowQuality(state.snowDepth);
  const quality = mods.snowQuality !== 0 ? Math.min(1, baseQuality + mods.snowQuality) : baseQuality;
  const reputationFactor =
    BALANCE.reputationDemandBase + (clamp(state.reputation, 0, 100) / 100) * BALANCE.reputationDemandScale;
  const chair = u.chairlift > 0 ? 1 : 0;

  // 1) potential demand per group (no waiting yet)
  const potential = SEGMENT_IDS.map((id, k) => {
    const seg = SEGMENTS[id];
    const attraction =
      seg.baseAttraction + seg.chairliftAttraction * chair + seg.bluePisteAttraction * u.blue_piste + st.network[k];
    const marketing = 1 + UPGRADES.marketing.effectPerLevel * u.marketing * seg.marketingReach;
    const snow = 1 - seg.snowSensitivity * (1 - quality);
    const price = priceDemandEffect(factor, seg.elasticity);
    return {
      id,
      attraction,
      price,
      demand: BALANCE.baseDemand * seg.share * reputationFactor * marketing * snow * attraction * price * mods.demand,
    };
  });
  const potentialDemand = potential.reduce((s, p) => s + p.demand, 0);

  // 2) waiting time ⇄ demand (damped fixed point, deterministic)
  // Same arithmetic as a map/reduce per iteration, but on two reused arrays.
  const nSeg = potential.length;
  let wait = waitMinutes(potentialDemand / Math.max(1, lift));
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
    const next = waitMinutes(arrivals / Math.max(1, lift));
    if (Math.abs(next - wait) < 1e-4) {
      wait = next;
      break;
    }
    wait = wait + (next - wait) * 0.5;
  }

  const demand = demands.reduce((s, d) => s + d, 0);
  const arrivals = arrivalsBy.reduce((s, a) => s + a, 0);
  const liftFactor = arrivals > lift ? lift / arrivals : 1;
  const visitorsBy = arrivalsBy.map((a) => a * liftFactor);
  const visitorsPerHour = visitorsBy.reduce((s, v) => s + v, 0);
  const lostAtParking = demand - arrivals;
  const lostAtLift = arrivals - visitorsPerHour;
  // Guests who stayed home because of the expected queues – a lift problem too.
  const lostToWaiting = Math.max(0, potentialDemand - demand);

  const carShare = demand > 0 ? demands.reduce((s, d, k) => s + d * SEGMENTS[SEGMENT_IDS[k]].carShare, 0) / demand : 0.7;
  const carGuestsPerHour = visitorsBy.reduce((s, v, k) => s + v * SEGMENTS[SEGMENT_IDS[k]].carShare, 0);
  // Guests by bus/train never need a parking spot: the parking lot limits
  // only the car guests of today's mix.
  const nonCarDemand = demands.reduce((s, d, k) => s + d * (1 - SEGMENTS[SEGMENT_IDS[k]].carShare), 0);
  const capacity = Math.min(lift, parking + nonCarDemand);

  // The bottleneck is the stage that turns away the most guests. Small losses
  // (< 2 % of the potential) do not count: then demand is the limit.
  let bottleneck: Bottleneck = 'demand';
  const liftLoss = lostAtLift + lostToWaiting;
  const threshold = Math.max(0.5, potentialDemand * 0.02);
  if (lostAtParking > threshold || liftLoss > threshold) bottleneck = liftLoss >= lostAtParking ? 'lift' : 'parking';

  // 3) satisfaction per group
  const p = BALANCE.piste;
  const pisteLoad = pistesCap > 0 ? visitorsPerHour / pistesCap : 0;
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
  // lifts have room. Mountain riders eat on the mountain.
  const tbarLift = lifts.find((l) => l.id === 'tbar');
  const tbarCap = tbarLift?.capacity ?? 0;
  const mountainCap = lifts.reduce((s, l) => s + (l.id === 'tbar' ? 0 : l.capacity), 0);
  const valleyWant = mountainCap > 0 ? visitorsBy.reduce((s, v, k) => s + v * SEGMENTS[SEGMENT_IDS[k]].valleyShare, 0) : visitorsPerHour;
  let valleyUse = Math.min(tbarCap, valleyWant);
  let mountainUse = Math.min(mountainCap, visitorsPerHour - valleyUse);
  valleyUse = Math.min(tbarCap, visitorsPerHour - mountainUse);
  mountainUse = Math.max(0, visitorsPerHour - valleyUse);
  let mountainShare = 0;
  let summitShare = 0;
  for (const l of lifts) {
    const side = l.id === 'tbar' ? valleyUse : mountainUse;
    const sideCap = l.id === 'tbar' ? tbarCap : mountainCap;
    l.usage = sideCap > 0 ? side * (l.capacity / sideCap) : 0;
    const share = visitorsPerHour > 0 ? l.usage / visitorsPerHour : 0;
    const def = LIFT_BY_ID.get(l.id);
    if (l.id === 'chairlift' || def?.mountain) mountainShare += share;
    if (def?.summit) summitShare += share;
  }

  // Buildings: guests use them once per visit, limited by capacity.
  const buildings = buildingUsage(u, visitorsBy, mountainShare, summitShare, mods);
  // Coverage per building, aligned with BUILDINGS (undefined = not built).
  const coverage: (number | undefined)[] = new Array(BUILDINGS.length).fill(undefined);
  for (const b of buildings) coverage[BUILDING_INDEX.get(b.id)!] = b.demand > 0 ? b.served / b.demand : 0;
  const comfortNew = st.comfortNew;
  const varietyNew = st.varietyNew;
  const patrol = Math.min(0.04, FLEET.snowmobileSatisfaction * u.snowmobile);

  const segments: SegmentEconomy[] = SEGMENT_IDS.map((id, k) => {
    const seg = SEGMENTS[id];
    const priceMood =
      factor > 1 ? -(factor - 1) * pr.satisfactionPenalty * seg.priceSensitivity : (1 - factor) * pr.satisfactionBonus;
    let services = 0;
    for (let j = 0; j < BUILDINGS.length; j++) {
      const cov = coverage[j];
      if (cov !== undefined) services += BUILDINGS[j].satisfaction * cov * Math.min(1, BUILDINGS[j].use[id] * 4);
    }
    const satisfaction = softCap(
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
        Math.min(w.satisfactionMax, waitBase * seg.waitSensitivity) -
        crowding +
        priceMood +
        mods.satisfaction,
    );
    const spend = BALANCE.spendBase + BALANCE.spendScale * satisfaction;
    const kiosk = kioskBase * seg.kioskFactor * spend;
    return {
      id,
      label: seg.label,
      demand: demands[k],
      visitors: visitorsBy[k],
      satisfaction,
      revenuePerGuest: price + kiosk + fee * seg.carShare,
      priceEffect: potential[k].price,
      waitEffect: waitDeterrence(wait, seg.waitSensitivity),
      attraction: potential[k].attraction,
    };
  });

  // Weighted by transported guests (who form the opinion); by demand if nobody comes.
  const weightOf = (s: SegmentEconomy) => (visitorsPerHour > 1e-6 ? s.visitors : s.demand + 1e-9);
  const weightSum = segments.reduce((s, x) => s + weightOf(x), 0);
  const satisfaction = segments.reduce((s, x) => s + x.satisfaction * weightOf(x), 0) / weightSum;

  const ticketRevenue = visitorsPerHour * price;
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
    { id: 'tickets', label: 'Skipässe', perHour: ticketRevenue },
    { id: 'kiosk', label: 'Kiosk', perHour: kioskRevenue },
    { id: 'parking', label: 'Parkgebühren', perHour: parkingRevenue },
    { id: 'gastronomy', label: 'Gastronomie', perHour: byRevenue.gastronomy },
    { id: 'lodging', label: 'Übernachtungen', perHour: byRevenue.lodging },
    { id: 'services', label: 'Verleih, Schule & Laden', perHour: byRevenue.services },
  ];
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
  const costs: CostItem[] = [
    // Basic staff is part of the facilities; mods.payroll adds additional staff and managers.
    item('staff', 'Personal', fx.staff + mods.payroll, c.staffPerGuest * visitorsPerHour),
    item('energy', 'Strom Lifte', fx.energy * mods.energy, c.energyPerGuest * visitorsPerHour * mods.energy),
    item('maintenance', 'Wartung & Unterhalt', fx.maintenance * mods.maintenance, 0),
    item('snowmaking', 'Beschneiung', UPGRADES.snowmaking.upkeepPerLevel * u.snowmaking * mods.snowmaking, 0),
    item('grooming', 'Pistenpräparation', UPGRADES.piste_grooming.upkeepPerLevel * u.piste_grooming, 0),
    item('marketing', 'Marketing', UPGRADES.marketing.upkeepPerLevel * u.marketing, 0),
    item('goods', 'Warenaufwand', 0, (kioskRevenue * c.goodsShare + buildingGoods) * mods.goods),
    item('buildings', 'Betrieb Gebäude', fx.buildings, 0),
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
    liftLoad: lift > 0 ? arrivals / lift : 0,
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
  };
}

/**
 * Long-term economy: reputation settled (fixed point) and snow at its
 * long-term average. Used for every forecast (upgrades, price) so the numbers
 * do not jump with the weather and the player sees the lasting effect.
 */
export function computeSteadyEconomy(state: EconomyInput, mods: EconomyModifiers = NO_MODIFIERS): Economy {
  const base = { ...state, snowDepth: averageSnowDepth(state.upgrades) };
  let reputation = clamp(state.reputation, 0, 100);
  let eco = computeEconomy({ ...base, reputation }, mods);
  for (let i = 0; i < 60; i++) {
    const next = eco.reputationTarget;
    if (Math.abs(next - reputation) < 0.01) break;
    reputation = reputation + (next - reputation) * 0.5;
    eco = computeEconomy({ ...base, reputation }, mods);
  }
  return eco;
}
