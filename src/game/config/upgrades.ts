import type { UpgradeId } from '../types';

export type UpgradeCategory = 'infrastructure' | 'operations' | 'business';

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
    baseCost: 1200,
    costGrowth: 1.65,
    maxLevel: 10,
    requires: { id: 'marketing', level: 1 },
    effectPerLevel: 0.45,
    upkeepPerLevel: 35,
    icon: 'parking',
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
];
