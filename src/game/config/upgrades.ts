import type { UpgradeId } from '../types';

export type UpgradeCategory = 'infrastructure' | 'operations' | 'business';

/**
 * 'upgrade'  – improves something that already exists (level 0 = basic state).
 * 'facility' – a new installation; level 0 means "not built yet", level 1 is
 *              the construction, higher levels are expansions.
 */
export type UpgradeKind = 'upgrade' | 'facility';

export interface UpgradeRequirement {
  id: UpgradeId;
  level: number;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  /** Short line shown on the card. */
  tagline: string;
  description: string;
  category: UpgradeCategory;
  kind: UpgradeKind;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  requires?: UpgradeRequirement;
  /** Effect strength per level – interpreted by economy.ts. */
  effectPerLevel: number;
  /** Additional operating costs per level and hour. */
  upkeepPerLevel: number;
  icon: string;
}

export const UPGRADES: Record<UpgradeId, UpgradeDefinition> = {
  lift_capacity: {
    id: 'lift_capacity',
    name: 'Schlepplift ausbauen',
    tagline: 'Mehr Bügel, schnelleres Seil',
    description:
      'Zusätzliche Bügel und ein stärkerer Antrieb erhöhen die Förderleistung. Ist der Lift der Engpass, kommen sofort mehr Gäste auf die Piste.',
    category: 'infrastructure',
    kind: 'upgrade',
    baseCost: 450,
    costGrowth: 1.62,
    maxLevel: 10,
    effectPerLevel: 0.4,
    upkeepPerLevel: 72, // lift energy grows with capacity (see economy)
    icon: 'lift',
  },
  piste_grooming: {
    id: 'piste_grooming',
    name: 'Pistenpräparation',
    tagline: 'Pistenraupe & Pflegeplan',
    description:
      'Eine Pistenraupe präpariert die Anfängerpiste. Bessere Pisten steigern Zufriedenheit, Ausgaben pro Gast und langfristig die Reputation.',
    category: 'operations',
    kind: 'upgrade',
    baseCost: 300,
    costGrowth: 1.55,
    maxLevel: 8,
    effectPerLevel: 0.05,
    upkeepPerLevel: 45,
    icon: 'groomer',
  },
  snowmaking: {
    id: 'snowmaking',
    name: 'Schneekanonen',
    tagline: 'Schneesicherheit bei jedem Wetter',
    description:
      'Technische Beschneiung hebt die Schneehöhe an. Mehr Schnee bedeutet bessere Pistenqualität und konstante Nachfrage.',
    category: 'infrastructure',
    kind: 'upgrade',
    baseCost: 700,
    costGrowth: 1.6,
    maxLevel: 8,
    requires: { id: 'piste_grooming', level: 1 },
    effectPerLevel: 9,
    upkeepPerLevel: 160,
    icon: 'snowcannon',
  },
  ticket_office: {
    id: 'ticket_office',
    name: 'Ticketkasse',
    tagline: 'Moderne Kasse, bessere Angebote',
    description:
      'Eine moderne Kasse mit attraktiven Tageskarten erlaubt einen höheren Ticketpreis. Leicht sinkende Zufriedenheit pro Stufe.',
    category: 'business',
    kind: 'upgrade',
    baseCost: 550,
    costGrowth: 1.7,
    maxLevel: 10,
    effectPerLevel: 4,
    upkeepPerLevel: 40,
    icon: 'ticket',
  },
  kiosk: {
    id: 'kiosk',
    name: 'Kiosk an der Talstation',
    tagline: 'Heisse Schokolade & Raclette',
    description:
      'Ein Kiosk verkauft Getränke und Snacks. Jede Stufe erhöht die Ausgaben pro Besucher und steigert die Zufriedenheit leicht.',
    category: 'business',
    kind: 'upgrade',
    baseCost: 900,
    costGrowth: 1.6,
    maxLevel: 10,
    requires: { id: 'lift_capacity', level: 2 },
    effectPerLevel: 6,
    upkeepPerLevel: 60,
    icon: 'kiosk',
  },
  marketing: {
    id: 'marketing',
    name: 'Marketing',
    tagline: 'Plakate, Prospekte, Mundpropaganda',
    description:
      'Werbekampagnen steigern die Nachfrage. Achtung: Ohne genügend Kapazität entstehen Warteschlangen und die Zufriedenheit sinkt.',
    category: 'business',
    kind: 'upgrade',
    baseCost: 800,
    costGrowth: 1.65,
    maxLevel: 10,
    requires: { id: 'lift_capacity', level: 1 },
    effectPerLevel: 0.22,
    upkeepPerLevel: 150,
    icon: 'marketing',
  },
  parking: {
    id: 'parking',
    name: 'Parkplatz erweitern',
    tagline: 'Mehr Platz für Tagesgäste',
    description:
      'Zusätzliche Parkfelder erhöhen die Zahl der Gäste, die pro Stunde anreisen können.',
    category: 'infrastructure',
    kind: 'upgrade',
    baseCost: 1200,
    costGrowth: 1.65,
    maxLevel: 10,
    requires: { id: 'marketing', level: 1 },
    effectPerLevel: 0.45,
    upkeepPerLevel: 35,
    icon: 'parking',
  },
  chairlift: {
    id: 'chairlift',
    name: '4er-Sesselbahn Schwarzgrat',
    tagline: 'Die erste grosse Investition',
    description:
      'Eine kuppelbare Vierersesselbahn vom Tal auf die Schulter des Schwarzgrats. Sie befördert zusätzlich zum Schlepplift Gäste bergwärts – jeder Gast wird nur einmal gezählt. Oben führt ein Ziehweg zur Anfängerpiste; die blaue Piste kann danach gebaut werden. Ausbaustufen fügen weitere Sessel hinzu.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 9500,
    costGrowth: 2.15,
    maxLevel: 5,
    requires: { id: 'lift_capacity', level: 3 },
    effectPerLevel: 380, // additional capacity per expansion level (see economy)
    upkeepPerLevel: 210,
    icon: 'chairlift',
  },
  blue_piste: {
    id: 'blue_piste',
    name: 'Blaue Piste Schwarzgrat',
    tagline: 'Mehr Abwechslung am Berg',
    description:
      'Eine leichte, blau markierte Piste von der Bergstation der Sesselbahn ins Tal – ideal für Familien und Wiedereinsteiger. Ein grösseres Pistenangebot lockt mehr Gäste an, rechtfertigt einen höheren Tageskartenpreis und verteilt die Skifahrer. Ausbaustufen verbreitern und beschneien die Piste.',
    category: 'operations',
    kind: 'facility',
    baseCost: 8000,
    costGrowth: 2.6,
    maxLevel: 3,
    requires: { id: 'chairlift', level: 1 },
    effectPerLevel: 1, // demand effect per guest group: config/guests.ts
    upkeepPerLevel: 140,
    icon: 'piste',
  },
};

export const UPGRADE_ORDER: UpgradeId[] = [
  'lift_capacity',
  'piste_grooming',
  'snowmaking',
  'ticket_office',
  'kiosk',
  'marketing',
  'parking',
  'chairlift',
  'blue_piste',
];
