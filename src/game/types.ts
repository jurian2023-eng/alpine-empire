/**
 * Core game types. Everything inside src/game is pure TypeScript without DOM
 * or rendering dependencies so the simulation can run in tests, in the
 * browser main loop and in the offline-progress calculation alike.
 */

import type { SegmentId } from './config/guests';
import type {
  AutopilotPermissionId,
  AutopilotStrategyId,
  MaintenancePlanId,
  ManagerId,
  ProgramId,
  StaffGroupId,
} from './config/staff';
import type { EventId, SeasonId, WeatherId } from './config/world';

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
  // Phase 06 – summer operations
  'hiking_trails',
  'bike_trails',
  'bike_rental',
  'viewing_platform',
  'summer_toboggan',
  // Phase 06 – weather protection and safety
  'weather_station',
  'water_reservoir',
  'snowmaking_hp',
  'wind_protection',
  'avalanche_protection',
  'rescue_station',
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
  /** Phase 05: staff, managers, training, maintenance, autopilot (save v5). */
  management: ManagementState;
  /** Phase 06: calendar, weather seed, snow zones, events (save v6). */
  world: WorldState;
}

/** A planned or running event. Days are game days of the world calendar. */
export interface PlannedEvent {
  id: EventId;
  /** Game day the preparation started, the event opens and ends (exclusive). */
  planDay: number;
  openDay: number;
  endDay: number;
  cost: number;
  /** Organised by the autopilot (marketing lead). */
  auto: boolean;
  /** Event revenue earned so far (CHF). */
  earned: number;
}

export interface WorldState {
  /** Seed of the deterministic weather (uint32). */
  seed: number;
  /** simTime of 1 December, year 1 (calendar start). */
  epoch: number;
  /** Snow depth per zone (valley, mountain, summit) in cm. */
  snow: [number, number, number];
  events: {
    planned: PlannedEvent[];
    /** Game day each kind of event last ended. */
    last: Partial<Record<EventId, number>>;
    held: number;
  };
}

/** What the world did during a span (offline report). */
export interface WorldReport {
  /** Game days per weather kind. */
  weather: Partial<Record<WeatherId, number>>;
  /** Seasons that began in this span. */
  seasons: SeasonId[];
  /** Events that ended in this span (reputation gained). */
  events: { id: EventId; reputation: number; revenue: number }[];
  /** Days with closed lifts or pistes for safety reasons. */
  closureDays: number;
  /** Lowest and highest effective snow depth (cm). */
  snowMin: number;
  snowMax: number;
  /** First and last game day of the span. */
  fromDay: number;
  toDay: number;
}

/** A training program or manager seminar in progress (simulated time, like construction). */
export interface TrainingProject {
  kind: 'program' | 'seminar';
  id: ProgramId | ManagerId;
  toLevel: number;
  cost: number;
  duration: number;
  progress: number;
}

export type ManagementAction = 'upgrade' | 'hire' | 'training' | 'price' | 'plan' | 'event';

/**
 * Why the autopilot acted. Stored as data; the UI writes the sentence.
 *  payback: value = hours until the investment is earned back
 *  satisfaction: value = change of satisfaction (0 … 1)
 *  price_*: value = new price factor
 *  plan: value = expected change of net income per hour
 */
export type ManagementReason = 'payback' | 'satisfaction' | 'growth' | 'price_profit' | 'price_growth' | 'price_satisfaction' | 'plan' | 'full_build' | 'event';

export interface ManagementLogEntry {
  /** simTime (s) of the decision. */
  t: number;
  action: ManagementAction;
  /** Upgrade, staff group, program/manager, plan id or 'price'. */
  target: string;
  /** New level, number of hired persons, new plan … */
  amount: number;
  cost: number;
  reason: ManagementReason;
  value: number;
  strategy: AutopilotStrategyId;
  /** Decided during the offline calculation. */
  offline: boolean;
}

export interface AutopilotSettings {
  enabled: boolean;
  /** Also decide during the calculated absence (offline progress). */
  offline: boolean;
  strategy: AutopilotStrategyId;
  permissions: Record<AutopilotPermissionId, boolean>;
  /** Safety reserve = max(minBalance, reserveHours × operating costs per hour). */
  reserveHours: number;
  minBalance: number;
  /** Share of the money above the reserve one investment may use at most (< 1). */
  maxShare: number;
  /** Absolute budget per investment (0 = no extra limit). */
  maxInvestment: number;
  /** Automatic spending per simulated day at most. */
  dailyLimit: number;
}

export interface ManagementState {
  /** Additional employees per group (the basic staff is derived from the facilities). */
  staff: Record<StaffGroupId, number>;
  /** Experience level of hired managers (0 = not hired, 1 … 3). */
  managers: Record<ManagerId, number>;
  /** Completed level per training program (0 … 3). */
  programs: Record<ProgramId, number>;
  training: TrainingProject[];
  maintenance: { plan: MaintenancePlanId; condition: number };
  autopilot: AutopilotSettings;
  /** Bookkeeping of the autopilot (all in simTime seconds). */
  nextDecisionAt: number;
  nextOperationsAt: number;
  priceHoldUntil: number;
  planHoldUntil: number;
  budgetDay: number;
  spentToday: number;
  /** Bounded log of automatic decisions (newest last). */
  log: ManagementLogEntry[];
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

/** 'trails': summer paths and toboggan run (valley capacity for summer guests, Phase 06). */
export type LiftId = 'tbar' | 'chairlift' | 'larch' | 'express' | 'gondola' | 'trails';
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
  | 'souvenir_shop'
  | 'bike_rental'
  | 'viewing_platform'
  | 'summer_toboggan';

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

export const REVENUE_IDS = ['tickets', 'kiosk', 'parking', 'gastronomy', 'lodging', 'services', 'events'] as const;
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
  /** Phase 05 (staff, managers, training, maintenance). Factors are 1, additions 0 by default. */
  energy: number;
  maintenance: number;
  vehicles: number;
  goods: number;
  snowmaking: number;
  grooming: number;
  snowQuality: number;
  gastronomy: number;
  lodging: number;
  services: number;
  pisteCapacity: number;
  /** Salaries of additional staff and managers per hour (part of «Personal»). */
  payroll: number;
  /** Phase 06: piste manager (machine snow), technical lead (wind), marketing lead (season campaigns). */
  snowmakingEffect: number;
  windSensitivity: number;
  seasonDemand: number;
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
  /** Phase 06: guests per hour doing summer activities (part of visitorsPerHour). */
  summerVisitors: number;
  /** Phase 06: share of the piste capacity open (snow and danger level), 0 … 1. */
  pisteAvailability: number;
  /** Phase 06: share of the piste capacity closed for safety (danger level) although it has snow, 0 … 1. */
  pisteSafetyClosed: number;
  /** Phase 06: share of the built lift capacity running (wind, storm, season), 0 … 1. */
  liftAvailability: number;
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
  /** Phase 05: what the management did in this span. */
  management: ManagementReport;
  /** Phase 06: weather, seasons, events of this span. */
  world: WorldReport;
  /** Resort before and after an absence (offline reports only, else null). */
  start: ReportSnapshot | null;
  end: ReportSnapshot | null;
}

export interface ReportSnapshot {
  money: number;
  reputation: number;
  visitorsPerHour: number;
  satisfaction: number;
  /** Additional employees and hired managers. */
  extraStaff: number;
  managers: number;
}

export interface ManagementReport {
  /** Money spent by the autopilot (investments, not operating costs). */
  invested: number;
  /** Automatic decisions (at most AUTOPILOT.reportActions, oldest first). */
  actions: ManagementLogEntry[];
  actionCount: number;
  /** Trainings and seminars finished in this span (offset in seconds). */
  trainings: { kind: TrainingProject['kind']; id: ProgramId | ManagerId; level: number; at: number }[];
  hired: number;
}
