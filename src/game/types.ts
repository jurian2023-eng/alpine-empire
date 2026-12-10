/**
 * Core game types. Everything inside src/game is pure TypeScript without DOM
 * or rendering dependencies so the simulation can run in tests, in the
 * browser main loop and in the offline-progress calculation alike.
 */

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
  stats: GameStats;
  tutorial: TutorialState;
}

export type Bottleneck = 'lift' | 'parking' | 'demand';

export type LiftId = 'tbar' | 'chairlift';

/** Uphill capacity of one lift (visitors per hour it can serve). */
export interface LiftCapacity {
  id: LiftId;
  label: string;
  capacity: number;
}

export interface CostItem {
  id: 'staff' | 'energy' | 'maintenance' | 'marketing' | 'goods';
  label: string;
  perHour: number;
}

export interface RevenueItem {
  id: 'tickets' | 'kiosk';
  label: string;
  perHour: number;
}

/** Derived, instantaneous economic snapshot of a game state. */
export interface Economy {
  /** Sum of all lifts – each visitor is counted once, whichever lift he uses. */
  liftCapacity: number; // visitors / hour
  lifts: LiftCapacity[];
  /** Number of open pistes. */
  pistes: number;
  parkingCapacity: number; // visitors / hour
  capacity: number; // min of all capacities
  demand: number; // visitors / hour wanting to come
  visitorsPerHour: number; // actually served
  utilization: number; // demand / capacity
  bottleneck: Bottleneck;
  ticketPrice: number;
  kioskSpend: number;
  /** Spending multiplier from satisfaction (applied to tickets and kiosk). */
  spendFactor: number;
  revenuePerVisitor: number;
  revenue: RevenueItem[];
  costs: CostItem[];
  grossPerHour: number;
  costsPerHour: number;
  netPerHour: number;
  snowTarget: number;
  snowQuality: number; // 0 … 1
  satisfaction: number; // 0 … 1
  reputationTarget: number; // 0 … 100
  skiersOnSlope: number; // estimate of concurrently present visitors
}

/** Accumulated results of advancing the simulation over a time span. */
export interface ProgressReport {
  seconds: number;
  visitors: number;
  gross: number;
  costs: number;
  net: number;
}
