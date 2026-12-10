import { BALANCE } from './config/balance';
import { SEGMENT_IDS, SEGMENTS } from './config/guests';
import { UPGRADES } from './config/upgrades';
import {
  UPGRADE_IDS,
  type Bottleneck,
  type CostItem,
  type Economy,
  type EconomyModifiers,
  type GameState,
  type LiftCapacity,
  type RevenueItem,
  type SegmentEconomy,
  type UpgradeLevels,
} from './types';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const NO_MODIFIERS: EconomyModifiers = Object.freeze({ demand: 1, liftCapacity: 1, satisfaction: 0, costs: 1 });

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

/** Capacity per lift. Guests are counted once at the resort entrance, the
 *  lifts only limit how many of them can be transported per hour. */
export function liftCapacities(upgrades: UpgradeLevels): LiftCapacity[] {
  const lifts: LiftCapacity[] = [{ id: 'tbar', label: 'Schlepplift', capacity: tbarCapacity(upgrades) }];
  if (upgrades.chairlift > 0) lifts.push({ id: 'chairlift', label: 'Sesselbahn', capacity: chairliftCapacity(upgrades) });
  return lifts;
}

export function liftCapacity(upgrades: UpgradeLevels): number {
  return tbarCapacity(upgrades) + chairliftCapacity(upgrades);
}

/** Car guests per hour the parking lot can take. */
export function parkingCapacity(upgrades: UpgradeLevels): number {
  return BALANCE.parkingBaseCapacity * (1 + UPGRADES.parking.effectPerLevel * upgrades.parking);
}

export function parkingFee(upgrades: UpgradeLevels): number {
  return upgrades.parking > 0 ? BALANCE.parkingFeeBase + BALANCE.parkingFeePerLevel * upgrades.parking : 0;
}

export function pisteCapacity(upgrades: UpgradeLevels): number {
  const p = BALANCE.piste;
  const blue = upgrades.blue_piste > 0 ? p.blueCapacity + p.bluePerLevel * (upgrades.blue_piste - 1) : 0;
  return (p.beginnerCapacity + blue) * (1 + p.groomingBonusPerLevel * upgrades.piste_grooming);
}

/** Fair ticket price for the current offer. */
export function referencePrice(upgrades: UpgradeLevels): number {
  return (
    BALANCE.ticketBasePrice +
    UPGRADES.ticket_office.effectPerLevel * upgrades.ticket_office +
    BALANCE.bluePiste.ticketPerLevel * upgrades.blue_piste
  );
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
  return Math.min(w.maxMinutes, w.minMinutes + w.scale * Math.pow(excess, w.exponent));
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

function totalLevels(upgrades: UpgradeLevels): number {
  let sum = 0;
  for (const id of UPGRADE_IDS) sum += upgrades[id];
  return sum;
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

  const lifts = liftCapacities(u);
  const lift = lifts.reduce((sum, l) => sum + l.capacity, 0) * mods.liftCapacity;
  const parking = parkingCapacity(u);
  const pistesCap = pisteCapacity(u);

  const quality = snowQuality(state.snowDepth);
  const reputationFactor =
    BALANCE.reputationDemandBase + (clamp(state.reputation, 0, 100) / 100) * BALANCE.reputationDemandScale;
  const chair = u.chairlift > 0 ? 1 : 0;

  // 1) potential demand per group (no waiting yet)
  const potential = SEGMENT_IDS.map((id) => {
    const seg = SEGMENTS[id];
    const attraction = seg.baseAttraction + seg.chairliftAttraction * chair + seg.bluePisteAttraction * u.blue_piste;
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
  let wait = waitMinutes(potentialDemand / Math.max(1, lift));
  let demands = potential.map((p) => p.demand);
  let arrivalsBy = demands;
  let parkingFactor = 1;
  for (let i = 0; i < 8; i++) {
    demands = potential.map((p) => p.demand * waitDeterrence(wait, SEGMENTS[p.id].waitSensitivity));
    const carDemand = demands.reduce((s, d, k) => s + d * SEGMENTS[SEGMENT_IDS[k]].carShare, 0);
    parkingFactor = carDemand > parking ? parking / carDemand : 1;
    arrivalsBy = demands.map((d, k) => {
      const car = SEGMENTS[SEGMENT_IDS[k]].carShare;
      return d * (1 - car + car * parkingFactor);
    });
    const arrivals = arrivalsBy.reduce((s, a) => s + a, 0);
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

  const segments: SegmentEconomy[] = SEGMENT_IDS.map((id, k) => {
    const seg = SEGMENTS[id];
    const priceMood =
      factor > 1 ? -(factor - 1) * pr.satisfactionPenalty * seg.priceSensitivity : (1 - factor) * pr.satisfactionBonus;
    const satisfaction = softCap(
      sat.base +
        seg.baseSatisfaction +
        seg.groomingWeight * u.piste_grooming +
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
  const revenue: RevenueItem[] = [
    { id: 'tickets', label: 'Skipässe', perHour: ticketRevenue },
    { id: 'kiosk', label: 'Kiosk', perHour: kioskRevenue },
    { id: 'parking', label: 'Parkgebühren', perHour: parkingRevenue },
  ];
  const grossPerHour = ticketRevenue + kioskRevenue + parkingRevenue;

  // 4) costs – fixed parts depend on what is built, variable parts on guests
  const c = BALANCE.costs;
  const m = mods.costs;
  const item = (id: CostItem['id'], label: string, fixed: number, variable: number): CostItem => ({
    id,
    label,
    perHour: (fixed + variable) * m,
    variablePerHour: variable * m,
  });
  const costs: CostItem[] = [
    item('staff', 'Personal', c.staffBase + c.staffPerLevel * totalLevels(u), c.staffPerGuest * visitorsPerHour),
    item(
      'energy',
      'Strom Lifte',
      c.liftEnergyBase + UPGRADES.lift_capacity.upkeepPerLevel * u.lift_capacity + UPGRADES.chairlift.upkeepPerLevel * u.chairlift,
      c.energyPerGuest * visitorsPerHour,
    ),
    item(
      'maintenance',
      'Wartung & Unterhalt',
      c.maintenanceBase +
        UPGRADES.ticket_office.upkeepPerLevel * u.ticket_office +
        UPGRADES.kiosk.upkeepPerLevel * u.kiosk +
        UPGRADES.parking.upkeepPerLevel * u.parking +
        UPGRADES.blue_piste.upkeepPerLevel * u.blue_piste,
      0,
    ),
    item('snowmaking', 'Beschneiung', UPGRADES.snowmaking.upkeepPerLevel * u.snowmaking, 0),
    item('grooming', 'Pistenpräparation', UPGRADES.piste_grooming.upkeepPerLevel * u.piste_grooming, 0),
    item('marketing', 'Marketing', UPGRADES.marketing.upkeepPerLevel * u.marketing, 0),
    item('goods', 'Warenaufwand Kiosk', 0, kioskRevenue * c.goodsShare),
  ];
  const costsPerHour = costs.reduce((sum, x) => sum + x.perHour, 0);
  const variableCostsPerHour = costs.reduce((sum, x) => sum + x.variablePerHour, 0);

  const kioskSpend = visitorsPerHour > 0 ? kioskRevenue / visitorsPerHour : kioskBase;
  const stay = segments.reduce((s, x, k) => s + x.visitors * SEGMENTS[SEGMENT_IDS[k]].stayHours, 0);

  return {
    liftCapacity: lift,
    lifts,
    pistes: 1 + (u.blue_piste > 0 ? 1 : 0),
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
    referencePrice: referencePrice(u),
    priceFactor: factor,
    ticketPrice: price,
    kioskSpend,
    parkingFee: fee,
    spendFactor: BALANCE.spendBase + BALANCE.spendScale * satisfaction,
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
