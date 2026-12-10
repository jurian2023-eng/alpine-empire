import { BALANCE } from './config/balance';
import { UPGRADES } from './config/upgrades';
import {
  UPGRADE_IDS,
  type Bottleneck,
  type CostItem,
  type Economy,
  type GameState,
  type LiftCapacity,
  type RevenueItem,
  type UpgradeLevels,
} from './types';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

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

/** Capacity per lift. Visitors are counted once at the resort entrance, the
 *  lifts only limit how many of them can be served per hour. */
export function liftCapacities(upgrades: UpgradeLevels): LiftCapacity[] {
  const lifts: LiftCapacity[] = [{ id: 'tbar', label: 'Schlepplift', capacity: tbarCapacity(upgrades) }];
  if (upgrades.chairlift > 0) lifts.push({ id: 'chairlift', label: 'Sesselbahn', capacity: chairliftCapacity(upgrades) });
  return lifts;
}

export function liftCapacity(upgrades: UpgradeLevels): number {
  return tbarCapacity(upgrades) + chairliftCapacity(upgrades);
}

export function parkingCapacity(upgrades: UpgradeLevels): number {
  return BALANCE.parkingBaseCapacity * (1 + UPGRADES.parking.effectPerLevel * upgrades.parking);
}

export function ticketPrice(upgrades: UpgradeLevels): number {
  return (
    BALANCE.ticketBasePrice +
    UPGRADES.ticket_office.effectPerLevel * upgrades.ticket_office +
    BALANCE.bluePiste.ticketPerLevel * upgrades.blue_piste
  );
}

export function kioskSpend(upgrades: UpgradeLevels): number {
  return UPGRADES.kiosk.effectPerLevel * upgrades.kiosk;
}

function totalLevels(upgrades: UpgradeLevels): number {
  let sum = 0;
  for (const id of UPGRADE_IDS) sum += upgrades[id];
  return sum;
}

/**
 * Instantaneous economy for a state. Pure function – the same code drives the
 * live simulation, offline progress and the upgrade previews in the UI.
 */
export function computeEconomy(
  state: Pick<GameState, 'upgrades' | 'reputation' | 'snowDepth' | 'simTime'>,
): Economy {
  const u = state.upgrades;
  const sat = BALANCE.satisfaction;

  const lifts = liftCapacities(u);
  const lift = lifts.reduce((sum, l) => sum + l.capacity, 0);
  const parking = parkingCapacity(u);
  const capacity = Math.min(lift, parking);

  const quality = snowQuality(state.snowDepth);
  const snowDemand = BALANCE.snow.demandBase + BALANCE.snow.demandScale * quality;
  const reputationFactor =
    BALANCE.reputationDemandBase + (clamp(state.reputation, 0, 100) / 100) * BALANCE.reputationDemandScale;
  const marketingFactor = 1 + UPGRADES.marketing.effectPerLevel * u.marketing;
  const pisteFactor =
    1 + UPGRADES.blue_piste.effectPerLevel * u.blue_piste + (u.chairlift > 0 ? BALANCE.chairlift.demandBonus : 0);
  const demand = BALANCE.baseDemand * reputationFactor * marketingFactor * pisteFactor * snowDemand;

  const visitorsPerHour = Math.min(demand, capacity);
  const utilization = capacity > 0 ? demand / capacity : 0;

  let bottleneck: Bottleneck = 'demand';
  if (demand > capacity) bottleneck = lift <= parking ? 'lift' : 'parking';

  const congestion = utilization > 1 ? Math.min(sat.congestionMax, (utilization - 1) * sat.congestionSlope) : 0;
  const satisfaction = clamp(
    sat.base +
      UPGRADES.piste_grooming.effectPerLevel * u.piste_grooming +
      sat.snowWeight * (quality - 0.5) +
      0.015 * u.kiosk +
      BALANCE.bluePiste.satisfactionPerLevel * u.blue_piste +
      (u.chairlift > 0 ? BALANCE.chairlift.satisfaction : 0) -
      0.012 * u.ticket_office -
      congestion,
    sat.min,
    sat.max,
  );

  // Happy guests buy upgrades (multi-day passes, extras) and spend more.
  const spendFactor = BALANCE.spendBase + BALANCE.spendScale * satisfaction;
  const price = ticketPrice(u);
  const kiosk = kioskSpend(u);
  const revenuePerVisitor = (price + kiosk) * spendFactor;

  const revenue: RevenueItem[] = [
    { id: 'tickets', label: 'Skipässe', perHour: visitorsPerHour * price * spendFactor },
    { id: 'kiosk', label: 'Kiosk', perHour: visitorsPerHour * kiosk * spendFactor },
  ];
  const grossPerHour = revenue[0].perHour + revenue[1].perHour;

  const c = BALANCE.costs;
  const costs: CostItem[] = [
    { id: 'staff', label: 'Personal', perHour: c.staffBase + c.staffPerLevel * totalLevels(u) },
    {
      id: 'energy',
      label: 'Energie',
      perHour:
        c.liftEnergyBase +
        UPGRADES.lift_capacity.upkeepPerLevel * u.lift_capacity +
        UPGRADES.chairlift.upkeepPerLevel * u.chairlift +
        UPGRADES.snowmaking.upkeepPerLevel * u.snowmaking,
    },
    {
      id: 'maintenance',
      label: 'Wartung & Betrieb',
      perHour:
        c.maintenanceBase +
        UPGRADES.piste_grooming.upkeepPerLevel * u.piste_grooming +
        UPGRADES.ticket_office.upkeepPerLevel * u.ticket_office +
        UPGRADES.kiosk.upkeepPerLevel * u.kiosk +
        UPGRADES.parking.upkeepPerLevel * u.parking +
        UPGRADES.blue_piste.upkeepPerLevel * u.blue_piste,
    },
    { id: 'marketing', label: 'Marketing', perHour: UPGRADES.marketing.upkeepPerLevel * u.marketing },
    { id: 'goods', label: 'Warenaufwand Kiosk', perHour: revenue[1].perHour * 0.3 },
  ];
  const costsPerHour = costs.reduce((sum, item) => sum + item.perHour, 0);

  return {
    liftCapacity: lift,
    lifts,
    pistes: 1 + (u.blue_piste > 0 ? 1 : 0),
    parkingCapacity: parking,
    capacity,
    demand,
    visitorsPerHour,
    utilization,
    bottleneck,
    ticketPrice: price,
    spendFactor,
    kioskSpend: kiosk,
    revenuePerVisitor,
    revenue,
    costs,
    grossPerHour,
    costsPerHour,
    netPerHour: grossPerHour - costsPerHour,
    snowTarget: snowTarget(state.simTime, u),
    snowQuality: quality,
    satisfaction,
    reputationTarget: satisfaction * 100,
    skiersOnSlope: visitorsPerHour * BALANCE.averageStayHours,
  };
}

/**
 * Economy once reputation has settled (fixed-point iteration). Used for the
 * "long-term" effect preview of upgrades so the player sees why it pays off.
 */
export function computeSteadyEconomy(
  state: Pick<GameState, 'upgrades' | 'reputation' | 'snowDepth' | 'simTime'>,
): Economy {
  let reputation = state.reputation;
  let eco = computeEconomy({ ...state, reputation });
  for (let i = 0; i < 40; i++) {
    const next = eco.reputationTarget;
    if (Math.abs(next - reputation) < 0.01) break;
    reputation = reputation + (next - reputation) * 0.5;
    eco = computeEconomy({ ...state, reputation });
  }
  return eco;
}
