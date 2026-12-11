import type { UpgradeId, UpgradeLevels } from '../types';

/**
 * Phase 05 – staff, departments, managers, training, maintenance and the
 * Alpine Autopilot. Pure data; the rules live in management.ts and
 * autopilot.ts. All balancing values of the management layer are here.
 *
 * Basic staffing ("Grundbesetzung") is derived from the built facilities and
 * is already paid through the existing cost items (Personal, Fuhrpark …).
 * Only additional staff, managers and training cost extra – an existing
 * resort therefore pays nothing more after the update.
 */

export const DEPARTMENT_IDS = ['lifts', 'pistes', 'technical', 'gastronomy', 'hotel', 'marketing', 'construction', 'finance'] as const;
export type DepartmentId = (typeof DEPARTMENT_IDS)[number];

export const STAFF_GROUP_IDS = [
  'lift',
  'ropeway_tech',
  'groomer_driver',
  'snow_master',
  'maintenance',
  'gastro',
  'hotel',
  'instructor',
  'admin',
  'marketing',
  'rescue',
  'construction',
] as const;
export type StaffGroupId = (typeof STAFF_GROUP_IDS)[number];

export const MANAGER_IDS = [
  'lift_manager',
  'piste_manager',
  'tech_lead',
  'gastro_lead',
  'hotel_manager',
  'marketing_lead',
  'construction_lead',
  'finance_manager',
  'ceo',
] as const;
export type ManagerId = (typeof MANAGER_IDS)[number];

export const PROGRAM_IDS = [
  'lift_training',
  'tech_training',
  'piste_training',
  'service_training',
  'safety_program',
  'efficiency_program',
  'sales_training',
  'construction_training',
] as const;
export type ProgramId = (typeof PROGRAM_IDS)[number];

/**
 * Effect channels. Multiplicative channels are stored as a change
 * (+0.06 = +6 %, −0.1 = −10 %); additive ones (satisfaction, snow quality,
 * reliability) as absolute values. Every channel has a hard cap, so no
 * combination of staff, managers and training can grow without bound.
 */
export const CHANNELS = [
  'demand',
  'liftCapacity',
  'satisfaction',
  'costs',
  'energy',
  'maintenance',
  'vehicles',
  'goods',
  'snowmaking',
  'grooming',
  'snowQuality',
  'gastronomy',
  'lodging',
  'services',
  'pisteCapacity',
  'constructionSpeed',
  'reliability',
] as const;
export type Channel = (typeof CHANNELS)[number];
export type Effects = Partial<Record<Channel, number>>;

/** Upper (or, for cost reductions, lower) bounds of every channel. */
export const CHANNEL_CAPS: Record<Channel, number> = {
  demand: 0.12,
  liftCapacity: 0.12,
  satisfaction: 0.05,
  costs: -0.08,
  energy: -0.25,
  maintenance: -0.3,
  vehicles: -0.2,
  goods: -0.15,
  snowmaking: -0.2,
  grooming: 0.4,
  snowQuality: 0.08,
  gastronomy: 0.3,
  lodging: 0.3,
  services: 0.3,
  pisteCapacity: 0.08,
  constructionSpeed: 0.5,
  reliability: 0.08,
};

export interface DepartmentDefinition {
  id: DepartmentId;
  name: string;
  manager: ManagerId;
}

export const DEPARTMENTS: Record<DepartmentId, DepartmentDefinition> = {
  lifts: { id: 'lifts', name: 'Liftbetrieb', manager: 'lift_manager' },
  pistes: { id: 'pistes', name: 'Pistenbetrieb', manager: 'piste_manager' },
  technical: { id: 'technical', name: 'Technik und Wartung', manager: 'tech_lead' },
  gastronomy: { id: 'gastronomy', name: 'Gastronomie', manager: 'gastro_lead' },
  hotel: { id: 'hotel', name: 'Hotellerie und Gästeservice', manager: 'hotel_manager' },
  marketing: { id: 'marketing', name: 'Marketing', manager: 'marketing_lead' },
  construction: { id: 'construction', name: 'Bau und Infrastruktur', manager: 'construction_lead' },
  finance: { id: 'finance', name: 'Finanzen', manager: 'finance_manager' },
};

export interface StaffGroupDefinition {
  id: StaffGroupId;
  name: string;
  /** Singular for one person. */
  person: string;
  department: DepartmentId;
  /** Salary of one additional employee per hour (CHF). */
  salary: number;
  /** One-off hiring cost (recruiting, onboarding) of the first additional employee. */
  hireCost: number;
  /** Factor per already employed additional person. */
  hireGrowth: number;
  /** Effects at full strength (see management.ts → groupStrength). */
  effects: Effects;
  /** What the team does – shown in the UI. */
  role: string;
  /** Basic staffing of the built resort (already paid by the existing costs). */
  base: (u: UpgradeLevels) => number;
  /** Is there anything for this group to do yet? */
  available: (u: UpgradeLevels) => boolean;
}

const lifts = (u: UpgradeLevels) =>
  1 + (u.chairlift > 0 ? 1 : 0) + (u.larch_lift > 0 ? 1 : 0) + (u.express_lift > 0 ? 1 : 0) + (u.gondola > 0 ? 1 : 0);
const liftLevels = (u: UpgradeLevels) => u.lift_capacity + u.chairlift + u.larch_lift + u.express_lift + u.gondola;
const pistes = (u: UpgradeLevels) =>
  1 + (u.blue_piste > 0 ? 1 : 0) + (u.larch_piste > 0 ? 1 : 0) + (u.red_piste > 0 ? 1 : 0) + (u.black_piste > 0 ? 1 : 0);
const levelSum = (u: UpgradeLevels) => Object.values(u).reduce((s, v) => s + v, 0);

export const STAFF_GROUPS: Record<StaffGroupId, StaffGroupDefinition> = {
  lift: {
    id: 'lift',
    name: 'Liftpersonal',
    person: 'Liftmitarbeiter/in',
    department: 'lifts',
    salary: 32,
    hireCost: 600,
    hireGrowth: 1.32,
    effects: { liftCapacity: 0.06 },
    role: 'Einstiegshilfe und Kontrolle – die Lifte laufen schneller voll.',
    base: (u) => 2 * lifts(u) + Math.floor(liftLevels(u) / 3),
    available: () => true,
  },
  ropeway_tech: {
    id: 'ropeway_tech',
    name: 'Seilbahntechniker',
    person: 'Seilbahntechniker/in',
    department: 'technical',
    salary: 45,
    hireCost: 1_500,
    hireGrowth: 1.35,
    effects: { energy: -0.08, reliability: 0.03 },
    role: 'Antriebe und Seile – weniger Strom, weniger Störungen.',
    base: (u) => lifts(u) - 1 + (u.gondola > 0 ? 2 : 0),
    available: (u) => u.chairlift > 0,
  },
  groomer_driver: {
    id: 'groomer_driver',
    name: 'Pistenraupenfahrer',
    person: 'Pistenraupenfahrer/in',
    department: 'pistes',
    salary: 38,
    hireCost: 1_200,
    hireGrowth: 1.35,
    effects: { grooming: 0.2 },
    role: 'Zusätzliche Nachtschichten – die Fahrzeuge präparieren mehr Fläche.',
    base: (u) => 1 + u.groomer_compact + u.groomer_winch,
    available: (u) => u.piste_grooming > 0,
  },
  snow_master: {
    id: 'snow_master',
    name: 'Schneemeister',
    person: 'Schneemeister/in',
    department: 'pistes',
    salary: 42,
    hireCost: 1_400,
    hireGrowth: 1.35,
    effects: { snowQuality: 0.05, snowmaking: -0.1 },
    role: 'Beschneiung zur richtigen Zeit – bessere Pisten, weniger Wasser und Strom.',
    base: (u) => 1 + Math.ceil(u.snowmaking / 2),
    available: (u) => u.snowmaking > 0,
  },
  maintenance: {
    id: 'maintenance',
    name: 'Wartungspersonal',
    person: 'Wartungsmitarbeiter/in',
    department: 'technical',
    salary: 34,
    hireCost: 900,
    hireGrowth: 1.33,
    effects: { maintenance: -0.1, reliability: 0.03 },
    role: 'Vorbeugende Wartung – günstiger Unterhalt, zuverlässigere Anlagen.',
    base: (u) => 1 + Math.floor(levelSum(u) / 8),
    available: () => true,
  },
  gastro: {
    id: 'gastro',
    name: 'Gastronomiepersonal',
    person: 'Servicemitarbeiter/in',
    department: 'gastronomy',
    salary: 28,
    hireCost: 700,
    hireGrowth: 1.32,
    effects: { gastronomy: 0.15 },
    role: 'Mehr Hände in Küche und Service – die Restaurants bewirten mehr Gäste.',
    base: (u) => (u.kiosk > 0 ? 1 : 0) + 3 * u.restaurant + 3 * u.mountain_hut + 4 * u.panorama_restaurant,
    available: (u) => u.restaurant + u.mountain_hut + u.panorama_restaurant > 0,
  },
  hotel: {
    id: 'hotel',
    name: 'Hotelpersonal',
    person: 'Hotelmitarbeiter/in',
    department: 'hotel',
    salary: 30,
    hireCost: 1_000,
    hireGrowth: 1.33,
    effects: { lodging: 0.15 },
    role: 'Empfang, Etage und Frühstück – mehr Zimmer können belegt werden.',
    base: (u) => 2 * u.guesthouse + 5 * u.hotel,
    available: (u) => u.guesthouse + u.hotel > 0,
  },
  instructor: {
    id: 'instructor',
    name: 'Skilehrer',
    person: 'Skilehrer/in',
    department: 'hotel',
    salary: 36,
    hireCost: 900,
    hireGrowth: 1.33,
    effects: { services: 0.15 },
    role: 'Mehr Kurse und Beratung – Verleih, Skischule und Laden bedienen mehr Gäste.',
    base: (u) => 3 * u.ski_school + u.rental + u.souvenir_shop,
    available: (u) => u.rental + u.ski_school + u.souvenir_shop > 0,
  },
  admin: {
    id: 'admin',
    name: 'Verwaltungspersonal',
    person: 'Verwaltungsmitarbeiter/in',
    department: 'finance',
    salary: 38,
    hireCost: 1_200,
    hireGrowth: 1.35,
    effects: { costs: -0.03 },
    role: 'Einkauf, Planung und Abrechnung – alle Betriebskosten sinken leicht.',
    base: (u) => 1 + u.ticket_office + Math.floor(levelSum(u) / 15),
    available: () => true,
  },
  marketing: {
    id: 'marketing',
    name: 'Marketingpersonal',
    person: 'Marketingmitarbeiter/in',
    department: 'marketing',
    salary: 42,
    hireCost: 1_500,
    hireGrowth: 1.36,
    effects: { demand: 0.05 },
    role: 'Kampagnen, Partner und soziale Medien – mehr Gäste wollen kommen.',
    base: (u) => u.marketing,
    available: (u) => u.marketing > 0,
  },
  rescue: {
    id: 'rescue',
    name: 'Rettungspersonal',
    person: 'Pistenretter/in',
    department: 'pistes',
    salary: 36,
    hireCost: 1_100,
    hireGrowth: 1.34,
    effects: { satisfaction: 0.02 },
    role: 'Pistendienst und Erste Hilfe – die Gäste fühlen sich sicher.',
    base: (u) => 1 + Math.floor(pistes(u) / 2) + u.snowmobile,
    available: (u) => u.chairlift > 0,
  },
  construction: {
    id: 'construction',
    name: 'Baupersonal',
    person: 'Bauarbeiter/in',
    department: 'construction',
    salary: 34,
    hireCost: 1_000,
    hireGrowth: 1.34,
    effects: { constructionSpeed: 0.25 },
    role: 'Verstärkt die Bautrupps – Bauprojekte werden schneller fertig.',
    base: (u) => 4 * (2 + (u.workshop >= 2 ? 1 : 0)),
    available: () => true,
  },
};

/** Additional employees per group at most. */
export const MAX_EXTRA_STAFF = 60;

/**
 * Strength of a staff group (0 … 1) for `extra` additional employees and
 * qualification `q` (0 … 3): trained basic staff already helps a little,
 * additional staff helps with diminishing returns (half strength at `half`).
 */
export const STAFF_TUNING = {
  qualificationBase: 0.08,
  qualificationBoost: 0.25,
  halfShare: 0.6,
  halfMin: 3,
} as const;

export type UnlockRule =
  | { kind: 'level'; id: UpgradeId; level: number }
  | { kind: 'reputation'; value: number }
  | { kind: 'upgradesBought'; value: number }
  | { kind: 'revenue'; value: number }
  | { kind: 'managers'; value: number };

export interface ManagerDefinition {
  id: ManagerId;
  name: string;
  department: DepartmentId | null;
  hireCost: number;
  /** Salary per hour (CHF), independent of the level. */
  salary: number;
  unlock: UnlockRule[];
  /** Effects per experience level 1, 2, 3. */
  effects: [Effects, Effects, Effects];
  /** What the manager is allowed to decide for the autopilot. */
  duty: string;
}

export const MANAGERS: Record<ManagerId, ManagerDefinition> = {
  lift_manager: {
    id: 'lift_manager',
    name: 'Liftmanager',
    department: 'lifts',
    hireCost: 12_000,
    salary: 90,
    unlock: [{ kind: 'level', id: 'chairlift', level: 1 }],
    effects: [{ liftCapacity: 0.03 }, { liftCapacity: 0.045 }, { liftCapacity: 0.06 }],
    duty: 'Plant Liftausbauten und das Liftpersonal.',
  },
  piste_manager: {
    id: 'piste_manager',
    name: 'Pistenmanager',
    department: 'pistes',
    hireCost: 18_000,
    salary: 100,
    unlock: [
      { kind: 'level', id: 'blue_piste', level: 1 },
      { kind: 'level', id: 'piste_grooming', level: 2 },
    ],
    effects: [
      { grooming: 0.1, pisteCapacity: 0.02 },
      { grooming: 0.15, pisteCapacity: 0.03 },
      { grooming: 0.2, pisteCapacity: 0.04 },
    ],
    duty: 'Plant Pisten, Präparation, Beschneiung, Pistenfahrzeuge und den Pistendienst.',
  },
  tech_lead: {
    id: 'tech_lead',
    name: 'Technischer Leiter',
    department: 'technical',
    hireCost: 30_000,
    salary: 120,
    unlock: [{ kind: 'level', id: 'workshop', level: 1 }],
    effects: [
      { maintenance: -0.06, energy: -0.03, reliability: 0.01 },
      { maintenance: -0.09, energy: -0.045, reliability: 0.02 },
      { maintenance: -0.12, energy: -0.06, reliability: 0.03 },
    ],
    duty: 'Organisiert die Wartung, plant Werkstatt, Fahrzeughalle und Servicefahrzeuge.',
  },
  gastro_lead: {
    id: 'gastro_lead',
    name: 'Gastronomieleiter',
    department: 'gastronomy',
    hireCost: 40_000,
    salary: 110,
    unlock: [{ kind: 'level', id: 'restaurant', level: 1 }],
    effects: [
      { gastronomy: 0.06, goods: -0.03 },
      { gastronomy: 0.09, goods: -0.045 },
      { gastronomy: 0.12, goods: -0.06 },
    ],
    duty: 'Plant Kiosk, Restaurants und das Gastronomiepersonal.',
  },
  hotel_manager: {
    id: 'hotel_manager',
    name: 'Hotelmanager',
    department: 'hotel',
    hireCost: 150_000,
    salary: 140,
    unlock: [{ kind: 'level', id: 'guesthouse', level: 1 }],
    effects: [
      { lodging: 0.06, services: 0.04 },
      { lodging: 0.09, services: 0.06 },
      { lodging: 0.12, services: 0.08 },
    ],
    duty: 'Plant Unterkünfte, Verleih, Skischule, Laden und deren Personal.',
  },
  marketing_lead: {
    id: 'marketing_lead',
    name: 'Marketingleiter',
    department: 'marketing',
    hireCost: 25_000,
    salary: 110,
    unlock: [{ kind: 'level', id: 'marketing', level: 3 }],
    effects: [{ demand: 0.03 }, { demand: 0.045 }, { demand: 0.06 }],
    duty: 'Plant Kampagnen und das Marketingpersonal, darf die Ticketpreise anpassen.',
  },
  construction_lead: {
    id: 'construction_lead',
    name: 'Bauleiter',
    department: 'construction',
    hireCost: 50_000,
    salary: 120,
    unlock: [{ kind: 'upgradesBought', value: 25 }],
    effects: [{ constructionSpeed: 0.1 }, { constructionSpeed: 0.15 }, { constructionSpeed: 0.2 }],
    duty: 'Führt neue Lifte, Pisten und Gebäude aus und plant das Baupersonal.',
  },
  finance_manager: {
    id: 'finance_manager',
    name: 'Finanzmanager',
    department: 'finance',
    hireCost: 80_000,
    salary: 150,
    unlock: [{ kind: 'revenue', value: 500_000 }],
    effects: [{ costs: -0.02 }, { costs: -0.03 }, { costs: -0.04 }],
    duty: 'Plant Kasse, Parkplatz und die Verwaltung, darf die Ticketpreise anpassen.',
  },
  ceo: {
    id: 'ceo',
    name: 'Geschäftsführer',
    department: null,
    hireCost: 400_000,
    salary: 300,
    unlock: [
      { kind: 'managers', value: 3 },
      { kind: 'reputation', value: 60 },
    ],
    effects: [{ satisfaction: 0.005 }, { satisfaction: 0.01 }, { satisfaction: 0.015 }],
    duty: 'Leitet den Alpine Autopilot und koordiniert alle Abteilungen.',
  },
};

/** Manager seminar to the next experience level: cost × hireCost, hours. */
export const MANAGER_SEMINAR = {
  costFactor: [0, 2, 6] as const,
  hours: [0, 2, 6] as const,
  maxLevel: 3,
};

export interface ProgramDefinition {
  id: ProgramId;
  name: string;
  /** Groups whose qualification rises with this program. */
  groups: StaffGroupId[];
  department: DepartmentId;
  /** Cost of level 1; every further level × PROGRAM_TUNING.costGrowth. */
  cost: number;
  /** Extra effects per completed level. */
  effects: Effects;
  description: string;
}

export const PROGRAMS: Record<ProgramId, ProgramDefinition> = {
  lift_training: {
    id: 'lift_training',
    name: 'Liftpersonal-Schulung',
    groups: ['lift'],
    department: 'lifts',
    cost: 3_000,
    effects: {},
    description: 'Schnelleres und sicheres Einsteigen.',
  },
  tech_training: {
    id: 'tech_training',
    name: 'Technische Weiterbildung',
    groups: ['ropeway_tech', 'maintenance'],
    department: 'technical',
    cost: 8_000,
    effects: {},
    description: 'Fehlersuche, Schmierplan und Diagnose für Techniker und Wartung.',
  },
  piste_training: {
    id: 'piste_training',
    name: 'Pistenfahrer- und Schneekurs',
    groups: ['groomer_driver', 'snow_master'],
    department: 'pistes',
    cost: 6_000,
    effects: { vehicles: -0.04 },
    description: 'Sparsames Fahren und gezielte Beschneiung; die Fahrzeuge kosten weniger.',
  },
  service_training: {
    id: 'service_training',
    name: 'Gästeservice-Schulung',
    groups: ['gastro', 'hotel', 'instructor'],
    department: 'hotel',
    cost: 10_000,
    effects: {},
    description: 'Freundlicher, schneller Service in Restaurants, Unterkünften und der Skischule.',
  },
  safety_program: {
    id: 'safety_program',
    name: 'Sicherheitsprogramm',
    groups: ['rescue'],
    department: 'pistes',
    cost: 12_000,
    effects: { satisfaction: 0.005, reliability: 0.01 },
    description: 'Übungen, Kontrollen und Erste Hilfe – mehr Sicherheit für Gäste und Anlagen.',
  },
  efficiency_program: {
    id: 'efficiency_program',
    name: 'Effizienzprogramm',
    groups: ['admin'],
    department: 'finance',
    cost: 20_000,
    effects: { energy: -0.03 },
    description: 'Energiesparen und schlanke Abläufe in allen Abteilungen.',
  },
  sales_training: {
    id: 'sales_training',
    name: 'Verkaufs- und Kampagnenkurs',
    groups: ['marketing'],
    department: 'marketing',
    cost: 9_000,
    effects: {},
    description: 'Bessere Kampagnen und Partnerangebote.',
  },
  construction_training: {
    id: 'construction_training',
    name: 'Baukurs',
    groups: ['construction'],
    department: 'construction',
    cost: 7_000,
    effects: {},
    description: 'Planung, Logistik und Arbeitssicherheit auf der Baustelle.',
  },
};

export const PROGRAM_TUNING = {
  maxLevel: 3,
  /** Cost factor per level (level 1 × 1, level 2 × 6, level 3 × 36). */
  costGrowth: 6,
  /** Duration of levels 1, 2, 3 in hours. */
  hours: [1, 3, 8] as const,
  /** Trainings and seminars that can run at the same time. */
  slots: 2,
};

export const MAINTENANCE_PLAN_IDS = ['basic', 'standard', 'intensive'] as const;
export type MaintenancePlanId = (typeof MAINTENANCE_PLAN_IDS)[number];

export const MAINTENANCE = {
  plans: {
    basic: { name: 'Minimal', target: 0.82, costFactor: 0.85, description: 'Nur das Nötigste: günstiger, aber mehr Störungen.' },
    standard: { name: 'Standard', target: 0.9, costFactor: 1, description: 'Regelmässige Kontrollen nach Plan.' },
    intensive: { name: 'Intensiv', target: 0.95, costFactor: 1.2, description: 'Vorbeugend und gründlich: teurer, kaum Störungen.' },
  } satisfies Record<MaintenancePlanId, { name: string; target: number; costFactor: number; description: string }>,
  /** Condition of a new or migrated resort (= standard target: no change). */
  start: 0.9,
  min: 0.7,
  max: 1,
  /** Relaxation time constant (s) of the condition. */
  tau: 4 * 3600,
  /** With a technical lead, each workshop level raises the reachable condition. */
  workshopPerLevel: 0.01,
  /** Crowded lifts wear faster: up to −wear at a lift load of wearFrom + wearRange. */
  wear: 0.05,
  wearFrom: 0.9,
  wearRange: 0.6,
  /** Lift capacity × (1 + capacityPerCondition × (condition − start)). */
  capacityPerCondition: 0.5,
} as const;

export const AUTOPILOT_STRATEGY_IDS = ['growth', 'profit', 'satisfaction', 'balanced', 'full_build'] as const;
export type AutopilotStrategyId = (typeof AUTOPILOT_STRATEGY_IDS)[number];

export const AUTOPILOT_PERMISSION_IDS = [
  'upgrade_existing',
  'hire_staff',
  'train_staff',
  'maintenance',
  'pricing',
  'vehicles',
  'buildings',
  'lifts',
  'pistes',
  // Phase 06 – new spending permissions, switched off by default (also for existing saves)
  'summer_offers',
  'safety',
  'events',
] as const;
export type AutopilotPermissionId = (typeof AUTOPILOT_PERMISSION_IDS)[number];

export const AUTOPILOT = {
  /** Minutes between investment decisions by CEO level 1, 2, 3. */
  intervalMinutes: [30, 20, 15] as const,
  /** Hours between price and maintenance-plan decisions. */
  operationsHours: 6,
  /** After a manual price or plan change the autopilot leaves it alone for … hours. */
  manualHoldHours: 24,
  reserveHoursOptions: [0, 2, 4, 8, 24] as const,
  minBalanceOptions: [0, 10_000, 100_000, 1_000_000, 10_000_000] as const,
  maxShareOptions: [0.25, 0.5, 0.75] as const,
  /** 0 = no limit per investment (the other limits still apply). */
  maxInvestmentOptions: [0, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000] as const,
  dailyLimitOptions: [10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000] as const,
  defaults: {
    reserveHours: 4,
    minBalance: 0,
    maxShare: 0.5,
    maxInvestment: 0,
    dailyLimit: 100_000,
  },
  /** Strategy thresholds: longest acceptable payback (h) and weights. */
  strategies: {
    growth: { name: 'Wachstum maximieren', maxPaybackHours: 96, visitorWeight: 40, satisfactionWeight: 0, unlockBonus: 400 },
    profit: { name: 'Nettogewinn maximieren', maxPaybackHours: 120, visitorWeight: 0, satisfactionWeight: 0, unlockBonus: 0 },
    satisfaction: { name: 'Zufriedenheit maximieren', maxPaybackHours: 120, visitorWeight: 0, satisfactionWeight: 1.5, unlockBonus: 0 },
    balanced: { name: 'Ausgewogen', maxPaybackHours: 60, visitorWeight: 10, satisfactionWeight: 0.3, unlockBonus: 200 },
    // Phase 06: builds every level the permissions allow, cheapest first; payback does not decide,
    // but the resort has to stay profitable over the year after each step.
    full_build: { name: 'Vollständiger Gebietsausbau', maxPaybackHours: 60, visitorWeight: 10, satisfactionWeight: 0.3, unlockBonus: 0 },
  } satisfies Record<AutopilotStrategyId, { name: string; maxPaybackHours: number; visitorWeight: number; satisfactionWeight: number; unlockBonus: number }>,
  /** Full build: value per hour a missing level counts (dominates the ranking, so levels come first). */
  fullBuildLevelValue: 1_000_000,
  /**
   * Events (permission «Veranstaltungen», marketing lead): planned when the
   * expected extra income covers `eventPayback` times the cost.
   */
  eventPayback: 1.2,
  /**
   * Finance manager: before a quiet season (little demand in the next
   * `quietDays` game days) the reserve is raised by `quietReserve`. Quiet =
   * mean ski + summer interest below `quietInterest` (late spring, Oct–Nov).
   */
  quietDays: 20,
  quietInterest: 0.85,
  quietReserve: 1.5,
  /** Satisfaction strategy: changes within ± this count as neutral for the guests. */
  satisfactionTolerance: 0.0005,
  /**
   * Satisfaction strategy: one step may cost at most this much forecast
   * satisfaction (a new lift first brings crowds; the next capacity step
   * more than wins it back) and only when its weighted value is positive.
   */
  satisfactionMaxDrop: 0.05,
  /** Satisfaction strategy: the price keeps at least this share of the best long-term profit. */
  satisfactionPriceShare: 0.9,
  /** Candidates per decision checked with the full long-term forecast (after a quick ranking). */
  fullChecks: 4,
  /**
   * Idle capital: money that lies around earns nothing. When the money above
   * the reserve is more than `ratio` times the price, the acceptable payback
   * grows with it, up to `maxStretch` times the strategy's limit.
   */
  idleCapital: { ratio: 10, maxStretch: 20 },
  /** Bounded management log. */
  logSize: 40,
  /** Actions listed in one report at most. */
  reportActions: 30,
} as const;

/** Department responsible for a facility or upgrade (decides which manager may expand it). */
export const UPGRADE_DEPARTMENT: Record<UpgradeId, DepartmentId> = {
  lift_capacity: 'lifts',
  chairlift: 'lifts',
  larch_lift: 'lifts',
  express_lift: 'lifts',
  gondola: 'lifts',
  piste_grooming: 'pistes',
  snowmaking: 'pistes',
  blue_piste: 'pistes',
  larch_piste: 'pistes',
  red_piste: 'pistes',
  black_piste: 'pistes',
  groomer_compact: 'pistes',
  groomer_winch: 'pistes',
  snowmobile: 'pistes',
  workshop: 'technical',
  vehicle_hall: 'technical',
  service_vehicle: 'technical',
  parking_garage: 'technical',
  kiosk: 'gastronomy',
  restaurant: 'gastronomy',
  mountain_hut: 'gastronomy',
  panorama_restaurant: 'gastronomy',
  guesthouse: 'hotel',
  hotel: 'hotel',
  rental: 'hotel',
  ski_school: 'hotel',
  souvenir_shop: 'hotel',
  marketing: 'marketing',
  ticket_office: 'finance',
  parking: 'finance',
  hiking_trails: 'marketing',
  bike_trails: 'marketing',
  bike_rental: 'marketing',
  viewing_platform: 'marketing',
  summer_toboggan: 'marketing',
  weather_station: 'pistes',
  water_reservoir: 'pistes',
  snowmaking_hp: 'pistes',
  wind_protection: 'lifts',
  avalanche_protection: 'pistes',
  rescue_station: 'pistes',
};
