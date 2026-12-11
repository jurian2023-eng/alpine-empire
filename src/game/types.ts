/**
 * Core game types. Everything inside src/game is pure TypeScript without DOM
 * or rendering dependencies so the simulation can run in tests, in the
 * browser main loop and in the offline-progress calculation alike.
 */

import type { SegmentId } from './config/guests';

export const UPGRADE_IDS = [
  'lift_capacity',
  'piste_grooming',
  'snowmaking',
  'ticket_office',
  'kiosk',
  'marketing',
  'parking',
  'chairlift',
  'blue_piste',
  // Phase 04 – new lifts and pistes
  'larch_lift',
  'larch_piste',
  'express_lift',
  'red_piste',
  'gondola',
  'black_piste',
  // Phase 04 – buildings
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
  // Phase 04 – fleet (level = number of vehicles)
  'groomer_compact',
  'groomer_winch',
  'snowmobile',
  'service_vehicle',
] as const;

export type UpgradeId = (typeof UPGRADE_IDS)[number];

export type UpgradeLevels = Record<UpgradeId, number>;

export interface GameStats {
  /** Lifetime number of visitors (fractional internally). */
  totalVisitors: number;
  totalRevenue: number;
  totalCosts: number;
  upgradesBought: number;
  /** Real seconds the simulation has run while the game was open. */
  onlineSeconds: number;
  /** Real seconds credited through offline progress. */
  offlineSeconds: number;
}

export interface TutorialState {
  introSeen: boolean;
  firstUpgradeDone: boolean;
}

/**
 * A construction project (or vehicle delivery). The money is paid when the
 * project is ordered; the level is raised exactly once, when `progress`
 * reaches `duration`. Progress is simulated time, so it continues offline.
 * The first `crews` projects in the list are under construction, the others
 * wait for a free crew ("geplant").
 */
export interface ConstructionProject {
  id: UpgradeId;
  /** Level the facility will have when the project is finished. */
  toLevel: number;
  cost: number;
  /** Seconds of work needed. */
  duration: number;
  /** Seconds of work done. */
  progress: number;
}

export interface ConstructionState {
  projects: ConstructionProject[];
}

export interface GameState {
  /** Save schema version (see save/migrations.ts). */
  version: number;
  createdAt: number;
  /**
   * Wall-clock timestamp (ms) up to which the simulation has been computed.
   * This is the single source of truth for offline progress and protects
   * against double credits: progress is only ever granted for the interval
   * (lastTickAt, now].
   */
  lastTickAt: number;
  /** Total simulated seconds since the resort was founded. Drives weather. */
  simTime: number;
  money: number;
  /** 0 … 100 */
  reputation: number;
  /** Snow depth on the piste in cm. */
  snowDepth: number;
  upgrades: UpgradeLevels;
  pricing: PricingState;
  stats: GameStats;
  history: HistoryState;
  tutorial: TutorialState;
  construction: ConstructionState;
  /** Reached milestones: id → simTime (s) when reached. */
  milestones: Record<string, number>;
}

export interface PricingState {
  /** Ticket price relative to the reference price (BALANCE.pricing range). */
  ticketFactor: number;
}

/** One closed interval of the finance history (values are totals, not rates). */
export interface HistorySample {
  /** simTime (s) at the end of the interval. */
  t: number;
  /** Length of the interval in seconds. */
  s: number;
  visitors: number;
  revenue: number;
  costs: number;
  /** Time-averaged values. */
  demand: number;
  satisfaction: number;
  utilization: number;
}

export interface HistoryDay extends HistorySample {
  revenueBy: Record<RevenueId, number>;
  costsBy: Record<CostId, number>;
}

/** Running sums of the interval that is still open. */
export interface HistoryAccumulator {
  s: number;
  visitors: number;
  revenue: number;
  costs: number;
  demandSecs: number;
  satisfactionSecs: number;
  utilizationSecs: number;
  revenueBy: Record<RevenueId, number>;
  costsBy: Record<CostId, number>;
}

/**
 * Bounded finance history: recent samples (e.g. 96 × 15 min = 24 h) and daily
 * totals (e.g. 14 days). Recorded by the simulation itself – online and
 * offline alike – so the history never double counts.
 */
export interface HistoryState {
  samples: HistorySample[];
  days: HistoryDay[];
  current: HistoryAccumulator;
  today: HistoryAccumulator;
}

export type Bottleneck = 'lift' | 'parking' | 'demand';

export type LiftId = 'tbar' | 'chairlift' | 'larch' | 'express' | 'gondola';
export type PisteId = 'beginner' | 'blue' | 'larch_blue' | 'red' | 'black';
export type Difficulty = 'beginner' | 'blue' | 'red' | 'black';

/** Uphill capacity of one lift (visitors per hour it can serve). */
export interface LiftCapacity {
  id: LiftId;
  label: string;
  /** Effective capacity – 0 while no piste is connected. */
  capacity: number;
  /** Capacity of the installation itself. */
  builtCapacity: number;
  /** false: built, but no open piste starts at its top station yet. */
  connected: boolean;
  /** Share of the transported guests riding this lift (allocation, not counted twice). */
  usage: number;
}

export interface PisteEconomy {
  id: PisteId;
  label: string;
  difficulty: Difficulty;
  level: number;
  capacity: number;
  /** Is a lift running that brings skiers to its start? */
  served: boolean;
}

export type BuildingId =
  | 'restaurant'
  | 'mountain_hut'
  | 'panorama_restaurant'
  | 'guesthouse'
  | 'hotel'
  | 'rental'
  | 'ski_school'
  | 'souvenir_shop';

/** Result of one guest-facing building (restaurant, hotel, rental …). */
export interface BuildingEconomy {
  id: BuildingId;
  label: string;
  level: number;
  /** Guests per hour who would like to use it. */
  demand: number;
  /** Guests per hour it can serve. */
  capacity: number;
  /** Guests per hour actually served (≤ demand, ≤ capacity). */
  served: number;
  revenuePerHour: number;
}

export interface GroomingEconomy {
  /** Grooming power of the fleet (1 = the original snow groomer). */
  power: number;
  /** Grooming need of the open pistes. */
  need: number;
  /** min(1, power / need) – how well the pistes are prepared each night. */
  coverage: number;
}

export interface FleetEconomy {
  vehicles: number;
  slots: number;
}

export const COST_IDS = ['staff', 'energy', 'maintenance', 'snowmaking', 'grooming', 'marketing', 'goods', 'buildings', 'vehicles'] as const;
export type CostId = (typeof COST_IDS)[number];

export const REVENUE_IDS = ['tickets', 'kiosk', 'parking', 'gastronomy', 'lodging', 'services'] as const;
export type RevenueId = (typeof REVENUE_IDS)[number];

export interface CostItem {
  id: CostId;
  label: string;
  perHour: number;
  /** Part of perHour that grows with the number of guests. */
  variablePerHour: number;
}

export interface RevenueItem {
  id: RevenueId;
  label: string;
  perHour: number;
}

/** Aggregate result for one guest group (see config/guests.ts). */
export interface SegmentEconomy {
  id: SegmentId;
  label: string;
  /** Guests per hour who want to come (after price and waiting time). */
  demand: number;
  /** Guests per hour actually transported (paying). */
  visitors: number;
  satisfaction: number;
  /** Ticket + kiosk + parking per guest of this group. */
  revenuePerGuest: number;
  /** Demand multiplier from the ticket price (1 = reference price). */
  priceEffect: number;
  /** Demand multiplier from expected waiting time (1 = no deterrence). */
  waitEffect: number;
  /** Attractiveness of the current offer for this group (1 = fully served). */
  attraction: number;
}

/**
 * Hooks for later automation (managers, staff, research). Every factor is 1
 * by default; src/game never reads anything that is not passed in here.
 */
export interface EconomyModifiers {
  demand: number;
  liftCapacity: number;
  satisfaction: number;
  costs: number;
}

/** Derived, instantaneous economic snapshot of a game state. */
export interface Economy {
  /** Sum of all lifts – each guest is counted once, whichever lift he uses. */
  liftCapacity: number; // guests / hour
  lifts: LiftCapacity[];
  /** Number of open pistes. */
  pistes: number;
  pisteList: PisteEconomy[];
  buildings: BuildingEconomy[];
  grooming: GroomingEconomy;
  fleet: FleetEconomy;
  /** Share of the guests riding a mountain lift (chairlifts, gondola). */
  mountainShare: number;
  /** Comfortable piste capacity (guests/h); above it pistes get crowded. */
  pisteCapacity: number;
  /** visitors / pisteCapacity (> 1 = crowded). */
  pisteLoad: number;
  /** Car guests per hour the parking lot can take. */
  parkingCapacity: number;
  carGuestsPerHour: number;
  /** Share of car guests in the current demand mix. */
  carShare: number;
  /** Guests per hour the whole chain (parking → lifts) can handle with today's guest mix. */
  capacity: number;
  /** Guests/h who would come without waiting times (offer, price, reputation, snow). */
  potentialDemand: number;
  /** Guests/h who want to come after expected waiting times. */
  demand: number;
  /** Guests/h who found a parking spot or came by public transport. */
  arrivals: number;
  /** Guests/h actually transported – the only number that pays and is counted. */
  visitorsPerHour: number;
  lostAtParking: number;
  lostAtLift: number;
  /** Guests/h who did not come because of the expected waiting time. */
  lostToWaiting: number;
  /** visitors / capacity – how much of the possible capacity is used (0 … 1). */
  utilization: number;
  /** arrivals / liftCapacity – above 1 queues are longer than the lifts can clear. */
  liftLoad: number;
  waitMinutes: number;
  bottleneck: Bottleneck;
  /** Fair price for the current offer (ticket office, pistes). */
  referencePrice: number;
  priceFactor: number;
  ticketPrice: number;
  /** Average kiosk spending per transported guest. */
  kioskSpend: number;
  parkingFee: number;
  /** Average kiosk spending multiplier from satisfaction. */
  spendFactor: number;
  revenuePerVisitor: number;
  revenue: RevenueItem[];
  costs: CostItem[];
  grossPerHour: number;
  costsPerHour: number;
  /** Part of the costs that grows with guests. */
  variableCostsPerHour: number;
  netPerHour: number;
  snowTarget: number;
  snowQuality: number; // 0 … 1
  satisfaction: number; // 0 … 1, weighted by guests
  reputationTarget: number; // 0 … 100
  skiersOnSlope: number; // estimate of concurrently present visitors
  segments: SegmentEconomy[];
}

/** Accumulated results of advancing the simulation over a time span. */
export interface ProgressReport {
  seconds: number;
  visitors: number;
  gross: number;
  costs: number;
  net: number;
  revenueBy: Record<RevenueId, number>;
  costsBy: Record<CostId, number>;
  /** Projects finished in this span (offset in seconds from its start). */
  completed: { id: UpgradeId; level: number; at: number }[];
  /** Milestones reached in this span. */
  milestones: string[];
}
