import type { SegmentId } from './guests';
import type { BuildingId, Difficulty, LiftId, PisteId, RevenueId, UpgradeId } from '../types';

/**
 * Data of the ski area network (Phase 04): which lift brings skiers to which
 * piste, what each building offers to which guest group. economy.ts reads
 * only these tables – new installations are added here, not in the formulas.
 */

export interface LiftDefinition {
  id: LiftId;
  /** Upgrade that builds/expands it; null = always there (T-bar). */
  upgrade: UpgradeId | null;
  name: string;
  /** Pistes starting at the top station. The lift transports only if one is open. */
  serves: PisteId[];
  /** Mountain lift: its riders eat on the mountain (hut, panorama restaurant). */
  mountain: boolean;
  /** Riders reach the summit (panorama restaurant). */
  summit: boolean;
  /** Capacity at level 1 and per further level (guests/h). */
  baseCapacity: number;
  perLevel: number;
  /** Comfort bonus on satisfaction (× segment comfort weight). */
  comfort: number;
  /** Extra attraction per guest group once built (scenic ride, fast access). */
  attraction: Partial<Record<SegmentId, number>>;
  /** Ticket price bonus (larger ski area), CHF. */
  ticketBonus: number;
}

/** New lifts of Phase 04 (T-bar and Schwarzgrat chairlift keep their own formulas). */
export const LIFTS: LiftDefinition[] = [
  {
    id: 'larch',
    upgrade: 'larch_lift',
    name: 'Sesselbahn Lärchenhang',
    serves: ['larch_blue'],
    mountain: true,
    summit: false,
    baseCapacity: 600,
    perLevel: 160,
    comfort: 0.01,
    attraction: { families: 0.05, intermediate: 0.05, beginners: 0.02 },
    ticketBonus: 1,
  },
  {
    id: 'express',
    upgrade: 'express_lift',
    name: 'Arvenhorn-Express',
    serves: ['red'],
    mountain: true,
    summit: false,
    baseCapacity: 1000,
    perLevel: 260,
    comfort: 0.025,
    attraction: { intermediate: 0.1, experts: 0.1, tourists: 0.1, families: 0.05 },
    ticketBonus: 2,
  },
  {
    id: 'gondola',
    upgrade: 'gondola',
    name: 'Gondelbahn Gletscherhorn',
    // the traverse from the top station joins the red piste
    serves: ['black', 'red'],
    mountain: true,
    summit: true,
    baseCapacity: 900,
    perLevel: 230,
    comfort: 0.03,
    attraction: { tourists: 0.45, families: 0.12, intermediate: 0.1, experts: 0.12, beginners: 0.05 },
    ticketBonus: 4,
  },
];

export interface PisteDefinition {
  id: PisteId;
  upgrade: UpgradeId;
  name: string;
  difficulty: Difficulty;
  /** Comfortable capacity at level 1 and per further level (guests/h). */
  capacity: number;
  perLevel: number;
  /** Night grooming effort (the beginner and Schwarzgrat pistes need 0.5 each). */
  groomingNeed: number;
  /** Ticket price bonus per level, CHF. */
  ticketPerLevel: number;
  /** Variety satisfaction per level (× segment variety weight). */
  varietyPerLevel: number;
}

/** New pistes of Phase 04 (beginner and Schwarzgrat blue keep their formulas). */
export const PISTES: PisteDefinition[] = [
  {
    id: 'larch_blue',
    upgrade: 'larch_piste',
    name: 'Blaue Piste Lärchenhang',
    difficulty: 'blue',
    capacity: 900,
    perLevel: 400,
    groomingNeed: 0.5,
    ticketPerLevel: 1.5,
    varietyPerLevel: 0.012,
  },
  {
    id: 'red',
    upgrade: 'red_piste',
    name: 'Rote Piste Arvenhorn',
    difficulty: 'red',
    capacity: 1400,
    perLevel: 500,
    groomingNeed: 0.7,
    ticketPerLevel: 3,
    varietyPerLevel: 0.02,
  },
  {
    id: 'black',
    upgrade: 'black_piste',
    name: 'Schwarze Piste Gletscherhorn',
    difficulty: 'black',
    capacity: 1000,
    perLevel: 400,
    groomingNeed: 1.0,
    ticketPerLevel: 4,
    varietyPerLevel: 0.02,
  },
];

/**
 * A larger ski area attracts every guest group: each level of a Phase 04
 * piste adds this much attraction for all groups (on top of the groups'
 * own difficulty preferences in config/guests.ts).
 */
export const AREA_ATTRACTION_PER_PISTE_LEVEL = 0.05;

/** Grooming need of the original pistes (beginner + Schwarzgrat blue = 1.0). */
export const BASE_GROOMING_NEED = { beginner: 0.5, blue: 0.5 } as const;

export type BuildingZone = 'valley' | 'mountain' | 'summit';

export interface BuildingDefinition {
  id: BuildingId;
  upgrade: UpgradeId;
  revenue: Extract<RevenueId, 'gastronomy' | 'lodging' | 'services'>;
  /** Gastronomy only: where the guests eat. */
  zone: BuildingZone;
  /** Share of each group's guests who want to use it (once per visit). */
  use: Record<SegmentId, number>;
  /** Price per use, CHF. */
  price: number;
  /** Price × spend factor (happy guests spend more) – shops and restaurants. */
  spendScaled: boolean;
  /** Guests per hour at level 1 and per further level. */
  capacity: number;
  perLevel: number;
  /** Share of the revenue spent on goods (food, rental equipment). */
  goodsShare: number;
  /** Attraction per guest group at level 1; each further level adds 30 %. */
  attraction: Partial<Record<SegmentId, number>>;
  /** Satisfaction bonus for its users at full coverage. */
  satisfaction: number;
  /**
   * Phase 06: when it is open. 'winter' = skiers only (rental, ski school),
   * 'summer' = summer guests only, 'all' (default) = year-round.
   */
  season?: 'winter' | 'summer' | 'all';
  /** Phase 06: share of the summer guests who use it (default: `use`). */
  summerUse?: Record<SegmentId, number>;
}

/** Meals: every guest eats at most once – the restaurants share this demand. */
const MEAL_SHARE: Record<SegmentId, number> = { beginners: 0.5, families: 0.7, intermediate: 0.55, experts: 0.45, tourists: 0.75 };
const OVERNIGHT_SHARE: Record<SegmentId, number> = { beginners: 0.03, families: 0.1, intermediate: 0.05, experts: 0.06, tourists: 0.3 };

export const BUILDINGS: BuildingDefinition[] = [
  {
    id: 'restaurant',
    upgrade: 'restaurant',
    revenue: 'gastronomy',
    zone: 'valley',
    use: MEAL_SHARE,
    price: 28,
    spendScaled: true,
    capacity: 220,
    perLevel: 160,
    goodsShare: 0.35,
    attraction: { families: 0.02, tourists: 0.02 },
    satisfaction: 0.02,
  },
  {
    id: 'mountain_hut',
    upgrade: 'mountain_hut',
    revenue: 'gastronomy',
    zone: 'mountain',
    use: MEAL_SHARE,
    price: 34,
    spendScaled: true,
    capacity: 320,
    perLevel: 220,
    goodsShare: 0.35,
    attraction: { families: 0.02, intermediate: 0.02, tourists: 0.03 },
    satisfaction: 0.03,
  },
  {
    id: 'panorama_restaurant',
    upgrade: 'panorama_restaurant',
    revenue: 'gastronomy',
    zone: 'summit',
    use: MEAL_SHARE,
    price: 52,
    spendScaled: true,
    capacity: 500,
    perLevel: 250,
    goodsShare: 0.33,
    attraction: { tourists: 0.12, families: 0.02, experts: 0.02 },
    satisfaction: 0.03,
  },
  {
    id: 'guesthouse',
    upgrade: 'guesthouse',
    revenue: 'lodging',
    zone: 'valley',
    use: OVERNIGHT_SHARE,
    price: 85,
    spendScaled: false,
    capacity: 60,
    perLevel: 35,
    goodsShare: 0.12,
    attraction: { tourists: 0.06, families: 0.04, experts: 0.02 },
    satisfaction: 0.02,
  },
  {
    id: 'hotel',
    upgrade: 'hotel',
    revenue: 'lodging',
    zone: 'valley',
    use: OVERNIGHT_SHARE,
    price: 160,
    spendScaled: false,
    capacity: 180,
    perLevel: 90,
    goodsShare: 0.15,
    attraction: { tourists: 0.14, experts: 0.04, families: 0.04, intermediate: 0.02 },
    satisfaction: 0.03,
  },
  {
    id: 'rental',
    upgrade: 'rental',
    season: 'winter',
    revenue: 'services',
    zone: 'valley',
    use: { beginners: 0.5, families: 0.35, intermediate: 0.12, experts: 0.04, tourists: 0.45 },
    price: 28,
    spendScaled: false,
    capacity: 150,
    perLevel: 110,
    goodsShare: 0.12,
    attraction: { beginners: 0.05, tourists: 0.04, families: 0.02 },
    satisfaction: 0.02,
  },
  {
    id: 'ski_school',
    upgrade: 'ski_school',
    season: 'winter',
    revenue: 'services',
    zone: 'valley',
    use: { beginners: 0.3, families: 0.25, intermediate: 0.04, experts: 0, tourists: 0.1 },
    price: 55,
    spendScaled: false,
    capacity: 80,
    perLevel: 60,
    goodsShare: 0,
    attraction: { beginners: 0.1, families: 0.06, tourists: 0.02 },
    satisfaction: 0.03,
  },
  {
    id: 'souvenir_shop',
    upgrade: 'souvenir_shop',
    revenue: 'services',
    zone: 'valley',
    use: { beginners: 0.05, families: 0.12, intermediate: 0.05, experts: 0.03, tourists: 0.3 },
    price: 16,
    spendScaled: true,
    capacity: 150,
    perLevel: 100,
    goodsShare: 0.45,
    attraction: { tourists: 0.03 },
    satisfaction: 0.01,
  },
  // Phase 06 – summer offers with a building
  {
    id: 'bike_rental',
    upgrade: 'bike_rental',
    revenue: 'services',
    zone: 'valley',
    season: 'summer',
    use: { beginners: 0, families: 0, intermediate: 0, experts: 0, tourists: 0 },
    summerUse: { beginners: 0.04, families: 0.12, intermediate: 0.08, experts: 0.4, tourists: 0.1 },
    price: 45,
    spendScaled: false,
    capacity: 90,
    perLevel: 70,
    goodsShare: 0.15,
    attraction: {},
    satisfaction: 0.02,
  },
  {
    id: 'viewing_platform',
    upgrade: 'viewing_platform',
    revenue: 'services',
    zone: 'summit',
    season: 'all',
    use: { beginners: 0.05, families: 0.12, intermediate: 0.08, experts: 0.04, tourists: 0.35 },
    summerUse: { beginners: 0.25, families: 0.35, intermediate: 0.3, experts: 0.1, tourists: 0.6 },
    price: 18,
    spendScaled: true,
    capacity: 400,
    perLevel: 300,
    goodsShare: 0.05,
    attraction: { tourists: 0.04 },
    satisfaction: 0.02,
  },
  {
    id: 'summer_toboggan',
    upgrade: 'summer_toboggan',
    revenue: 'services',
    zone: 'valley',
    season: 'summer',
    use: { beginners: 0, families: 0, intermediate: 0, experts: 0, tourists: 0 },
    summerUse: { beginners: 0.3, families: 0.55, intermediate: 0.12, experts: 0.05, tourists: 0.35 },
    price: 9,
    spendScaled: false,
    capacity: 260,
    perLevel: 160,
    goodsShare: 0.02,
    attraction: {},
    satisfaction: 0.03,
  },
];

/** Gastronomy demand that finds no seat upstairs goes one level down (partly). */
export const MEAL_SPILL = { summitToMountain: 0.8, mountainToValley: 0.5 } as const;

export const FLEET = {
  /** Parking slots without a vehicle hall (open air). */
  baseSlots: 2,
  /** Grooming power of the original snow groomer. */
  basePower: 1,
  /** Grooming power bonus per vehicle hall level. */
  hallPowerBonus: 0.05,
  /** Without a winch groomer the black piste needs this much more grooming. */
  blackWithoutWinch: 2,
  /** Snowmobiles: satisfaction per vehicle. */
  snowmobileSatisfaction: 0.008,
} as const;

export const TECHNICAL = {
  /** Maximum combined cost reduction of workshop and service vehicles. */
  maxCostReduction: 0.3,
} as const;

/** Attraction of a building at a level: level 1 = table value, +30 % per further level. */
export function levelScale(level: number): number {
  return level > 0 ? 1 + 0.3 * (level - 1) : 0;
}
