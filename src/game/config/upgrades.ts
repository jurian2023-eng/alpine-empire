import type { UpgradeId } from '../types';

export type UpgradeCategory = 'infrastructure' | 'operations' | 'business';

/**
 * 'upgrade'  – improves something that already exists (level 0 = basic state).
 * 'facility' – a new installation; level 0 means "not built yet", level 1 is
 *              the construction, higher levels are expansions. Every level
 *              is a construction project with a build time (construction.ts).
 * 'vehicle'  – a vehicle of the fleet; the level is the number of vehicles.
 *              Each vehicle is delivered after a short delivery time and
 *              needs a parking slot (vehicle hall).
 */
export type UpgradeKind = 'upgrade' | 'facility' | 'vehicle';

/** Where a facility appears in the build menu. */
export type BuildGroup =
  | 'lift'
  | 'piste'
  | 'gastronomy'
  | 'lodging'
  | 'service'
  | 'technical'
  | 'vehicle'
  | 'operations'
  | 'business'
  | 'summer'
  | 'safety';

/** Conditions besides built levels (resort development). */
export interface UnlockCondition {
  reputation?: number;
  visitors?: number;
}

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
  /** Facilities that must be built (or under construction) first. */
  requires?: UpgradeRequirement[];
  unlock?: UnlockCondition;
  group: BuildGroup;
  /** Construction / delivery time of level 1 in minutes (facilities, vehicles). */
  buildMinutes?: number;
  /** Factor per further level (default 1.4). */
  buildGrowth?: number;
  /** A facility that has to follow so this one earns money (lift → its piste). */
  partner?: UpgradeId;
  /** Effect strength per level – interpreted by economy.ts. */
  effectPerLevel: number;
  /** Additional operating costs per level and hour. */
  upkeepPerLevel: number;
  icon: string;
}

export const UPGRADES: Record<UpgradeId, UpgradeDefinition> = {
  lift_capacity: {
    id: 'lift_capacity',
    group: 'lift',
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
    group: 'operations',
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
    group: 'technical',
    name: 'Schneekanonen',
    tagline: 'Schneesicherheit bei jedem Wetter',
    description:
      'Technische Beschneiung hebt die Schneehöhe an. Mehr Schnee bedeutet bessere Pistenqualität und konstante Nachfrage.',
    category: 'infrastructure',
    kind: 'upgrade',
    baseCost: 700,
    costGrowth: 1.6,
    maxLevel: 8,
    requires: [{ id: 'piste_grooming', level: 1 }],
    effectPerLevel: 9,
    upkeepPerLevel: 160,
    icon: 'snowcannon',
  },
  ticket_office: {
    id: 'ticket_office',
    group: 'business',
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
    group: 'gastronomy',
    name: 'Kiosk an der Talstation',
    tagline: 'Heisse Schokolade & Raclette',
    description:
      'Ein Kiosk verkauft Getränke und Snacks. Jede Stufe erhöht die Ausgaben pro Besucher und steigert die Zufriedenheit leicht.',
    category: 'business',
    kind: 'upgrade',
    baseCost: 900,
    costGrowth: 1.6,
    maxLevel: 10,
    requires: [{ id: 'lift_capacity', level: 2 }],
    effectPerLevel: 6,
    upkeepPerLevel: 60,
    icon: 'kiosk',
  },
  marketing: {
    id: 'marketing',
    group: 'business',
    name: 'Marketing',
    tagline: 'Plakate, Prospekte, Mundpropaganda',
    description:
      'Werbekampagnen steigern die Nachfrage. Achtung: Ohne genügend Kapazität entstehen Warteschlangen und die Zufriedenheit sinkt.',
    category: 'business',
    kind: 'upgrade',
    baseCost: 800,
    costGrowth: 1.65,
    maxLevel: 10,
    requires: [{ id: 'lift_capacity', level: 1 }],
    effectPerLevel: 0.22,
    upkeepPerLevel: 150,
    icon: 'marketing',
  },
  parking: {
    id: 'parking',
    group: 'technical',
    name: 'Parkplatz erweitern',
    tagline: 'Mehr Platz für Tagesgäste',
    description:
      'Zusätzliche Parkfelder erhöhen die Zahl der Gäste, die pro Stunde anreisen können.',
    category: 'infrastructure',
    kind: 'upgrade',
    baseCost: 1200,
    costGrowth: 1.65,
    maxLevel: 10,
    requires: [{ id: 'marketing', level: 1 }],
    effectPerLevel: 0.45,
    upkeepPerLevel: 35,
    icon: 'parking',
  },
  chairlift: {
    id: 'chairlift',
    group: 'lift',
    name: '4er-Sesselbahn Schwarzgrat',
    tagline: 'Die erste grosse Investition',
    description:
      'Eine kuppelbare Vierersesselbahn vom Tal auf die Schulter des Schwarzgrats. Sie befördert zusätzlich zum Schlepplift Gäste bergwärts – jeder Gast wird nur einmal gezählt. Oben führt ein Ziehweg zur Anfängerpiste; die blaue Piste kann danach gebaut werden. Ausbaustufen fügen weitere Sessel hinzu.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 9500,
    costGrowth: 2.15,
    maxLevel: 5,
    requires: [{ id: 'lift_capacity', level: 3 }],
    effectPerLevel: 380, // additional capacity per expansion level (see economy)
    upkeepPerLevel: 210,
    buildMinutes: 4,
    icon: 'chairlift',
  },
  blue_piste: {
    id: 'blue_piste',
    group: 'piste',
    name: 'Blaue Piste Schwarzgrat',
    tagline: 'Mehr Abwechslung am Berg',
    description:
      'Eine leichte, blau markierte Piste von der Bergstation der Sesselbahn ins Tal – ideal für Familien und Wiedereinsteiger. Ein grösseres Pistenangebot lockt mehr Gäste an, rechtfertigt einen höheren Tageskartenpreis und verteilt die Skifahrer. Ausbaustufen verbreitern und beschneien die Piste.',
    category: 'operations',
    kind: 'facility',
    baseCost: 8000,
    costGrowth: 2.6,
    maxLevel: 3,
    requires: [{ id: 'chairlift', level: 1 }],
    effectPerLevel: 1, // demand effect per guest group: config/guests.ts
    upkeepPerLevel: 140,
    buildMinutes: 3,
    icon: 'piste',
  },

  // ------------------------------------------------------------ Phase 04
  larch_lift: {
    id: 'larch_lift',
    group: 'lift',
    name: '4er-Sesselbahn Lärchenhang',
    tagline: 'Neues Skigebiet im Osten',
    description:
      'Eine zweite Vierersesselbahn erschliesst den sonnigen Lärchenhang östlich des Dorfes. Sie befördert erst Gäste, wenn die blaue Piste Lärchenhang an ihrer Bergstation beginnt. Ausbaustufen fügen Sessel hinzu.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 38_000,
    costGrowth: 2.2,
    maxLevel: 4,
    requires: [
      { id: 'chairlift', level: 1 },
      { id: 'blue_piste', level: 1 },
    ],
    partner: 'larch_piste',
    effectPerLevel: 160,
    upkeepPerLevel: 260,
    buildMinutes: 10,
    icon: 'chairlift',
  },
  larch_piste: {
    id: 'larch_piste',
    group: 'piste',
    name: 'Blaue Piste Lärchenhang',
    tagline: 'Breite Familienabfahrt',
    description:
      'Eine breite, leichte Abfahrt durch den Lärchenwald zurück zur Talstation der Lärchenhang-Bahn. Familien und Fortgeschrittene schätzen die zusätzliche Abwechslung; die Pisten verteilen die Gäste besser.',
    category: 'operations',
    kind: 'facility',
    baseCost: 22_000,
    costGrowth: 2.4,
    maxLevel: 3,
    requires: [{ id: 'larch_lift', level: 1 }],
    effectPerLevel: 1,
    upkeepPerLevel: 150,
    buildMinutes: 6,
    icon: 'piste',
  },
  express_lift: {
    id: 'express_lift',
    group: 'lift',
    name: '6er-Sesselbahn Arvenhorn-Express',
    tagline: 'Schnell und komfortabel auf 2400 m',
    description:
      'Eine moderne, kuppelbare Sechsersesselbahn mit Wetterschutzhauben von der Talstation West hinauf unter das Arvenhorn. Sie erschliesst die rote Piste und ist Voraussetzung für die Gondelbahn. Ohne rote Piste befördert sie noch keine Gäste.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 320_000,
    costGrowth: 2.2,
    maxLevel: 5,
    requires: [{ id: 'larch_lift', level: 1 }],
    unlock: { reputation: 70, visitors: 100_000 },
    partner: 'red_piste',
    effectPerLevel: 260,
    upkeepPerLevel: 900,
    buildMinutes: 30,
    icon: 'chairlift',
  },
  red_piste: {
    id: 'red_piste',
    group: 'piste',
    name: 'Rote Piste Arvenhorn',
    tagline: 'Die erste anspruchsvolle Abfahrt',
    description:
      'Eine mittelschwere Abfahrt in weiten Kurven vom Arvenhorn zur Talstation West. Sie lockt Fortgeschrittene und erfahrene Skifahrer an und rechtfertigt einen höheren Tageskartenpreis.',
    category: 'operations',
    kind: 'facility',
    baseCost: 160_000,
    costGrowth: 2.4,
    maxLevel: 3,
    requires: [{ id: 'express_lift', level: 1 }],
    effectPerLevel: 1,
    upkeepPerLevel: 420,
    buildMinutes: 15,
    icon: 'piste',
  },
  gondola: {
    id: 'gondola',
    group: 'lift',
    name: 'Gondelbahn Gletscherhorn',
    tagline: 'Das Wahrzeichen der Arvenalp',
    description:
      '10er-Kabinen schweben vom Dorf hinauf auf das Gletscherhorn. Die Bahn erschliesst die schwarze Piste und über eine Traverse auch die rote Piste. Touristen lieben die Fahrt; sie ist Voraussetzung für das Panorama-Restaurant.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 2_400_000,
    costGrowth: 2.1,
    maxLevel: 5,
    requires: [
      { id: 'express_lift', level: 1 },
      { id: 'red_piste', level: 1 },
    ],
    unlock: { reputation: 85, visitors: 750_000 },
    partner: 'black_piste',
    effectPerLevel: 230,
    upkeepPerLevel: 3_200,
    buildMinutes: 90,
    icon: 'gondola',
  },
  black_piste: {
    id: 'black_piste',
    group: 'piste',
    name: 'Schwarze Piste Gletscherhorn',
    tagline: 'Steil, lang, legendär',
    description:
      'Eine schwierige Abfahrt vom Gletscherhorn durch das westliche Couloir. Sie zieht erfahrene Skifahrer aus der ganzen Schweiz an. Ohne Windenraupe ist sie nur schwer zu präparieren.',
    category: 'operations',
    kind: 'facility',
    baseCost: 1_100_000,
    costGrowth: 2.4,
    maxLevel: 3,
    requires: [{ id: 'gondola', level: 1 }],
    effectPerLevel: 1,
    upkeepPerLevel: 1_400,
    buildMinutes: 30,
    icon: 'piste',
  },
  restaurant: {
    id: 'restaurant',
    group: 'gastronomy',
    name: 'Restaurant Talstation',
    tagline: 'Rösti, Älplermagronen, Sonnenterrasse',
    description:
      'Ein Selbstbedienungsrestaurant neben der Talstation. Gäste, die im Tal zu Mittag essen, bringen zusätzlichen Umsatz – begrenzt durch die Sitzplätze. Zufriedene Gäste geben mehr aus.',
    category: 'business',
    kind: 'facility',
    baseCost: 3_800,
    costGrowth: 1.8,
    maxLevel: 5,
    requires: [{ id: 'kiosk', level: 1 }],
    effectPerLevel: 120,
    upkeepPerLevel: 90,
    buildMinutes: 5,
    icon: 'restaurant',
  },
  mountain_hut: {
    id: 'mountain_hut',
    group: 'gastronomy',
    name: 'Berghütte Schwarzgrat',
    tagline: 'Einkehr an der Bergstation',
    description:
      'Eine Holzhütte an der Bergstation der Sesselbahn. Gäste auf den Bergliften essen lieber oben als im Tal. Mehr Sitzplätze pro Ausbaustufe.',
    category: 'business',
    kind: 'facility',
    baseCost: 48_000,
    costGrowth: 1.9,
    maxLevel: 4,
    requires: [
      { id: 'chairlift', level: 1 },
      { id: 'restaurant', level: 1 },
    ],
    effectPerLevel: 160,
    upkeepPerLevel: 260,
    buildMinutes: 12,
    icon: 'restaurant',
  },
  panorama_restaurant: {
    id: 'panorama_restaurant',
    group: 'gastronomy',
    name: 'Panorama-Restaurant Gletscherhorn',
    tagline: 'Fine Dining auf 2900 m',
    description:
      'Ein verglastes Restaurant an der Bergstation der Gondelbahn mit Blick auf die Gletscher. Hohe Preise, viele Touristen – und ein Grund mehr, die Arvenalp zu besuchen.',
    category: 'business',
    kind: 'facility',
    baseCost: 1_600_000,
    costGrowth: 2.1,
    maxLevel: 5,
    requires: [{ id: 'gondola', level: 1 }],
    unlock: { visitors: 1_500_000 },
    effectPerLevel: 350,
    upkeepPerLevel: 1_800,
    buildMinutes: 60,
    icon: 'restaurant',
  },
  guesthouse: {
    id: 'guesthouse',
    group: 'lodging',
    name: 'Gästehaus Arvenblick',
    tagline: 'Die ersten Übernachtungsgäste',
    description:
      'Ein Gästehaus mit Frühstück im Dorf. Nur ein Teil der Skifahrer übernachtet – vor allem Touristen und Familien. Übernachtungsmöglichkeiten machen die Arvenalp für diese Gruppen attraktiver.',
    category: 'business',
    kind: 'facility',
    baseCost: 26_000,
    costGrowth: 1.9,
    maxLevel: 4,
    requires: [
      { id: 'restaurant', level: 1 },
      { id: 'chairlift', level: 1 },
    ],
    effectPerLevel: 35,
    upkeepPerLevel: 220,
    buildMinutes: 8,
    icon: 'hotel',
  },
  hotel: {
    id: 'hotel',
    group: 'lodging',
    name: 'Hotel Edelweiss',
    tagline: 'Vier Sterne am Pistenrand',
    description:
      'Ein Viersternehotel mit Wellnessbereich. Es beherbergt vor allem Touristen und anspruchsvolle Gäste zu hohen Preisen. Die Zimmer begrenzen die Übernachtungen; nicht jeder Skifahrer bleibt über Nacht.',
    category: 'business',
    kind: 'facility',
    baseCost: 650_000,
    costGrowth: 2.2,
    maxLevel: 5,
    requires: [
      { id: 'guesthouse', level: 2 },
      { id: 'mountain_hut', level: 1 },
    ],
    unlock: { reputation: 75, visitors: 250_000 },
    effectPerLevel: 90,
    upkeepPerLevel: 2_400,
    buildMinutes: 45,
    icon: 'hotel',
  },
  rental: {
    id: 'rental',
    group: 'service',
    name: 'Skiverleih',
    tagline: 'Ski, Boots und Helme vor Ort',
    description:
      'Anfänger, Familien und Touristen mieten ihre Ausrüstung gern direkt an der Talstation. Der Verleih bringt Umsatz pro Miete und macht das Gebiet für Einsteiger attraktiver.',
    category: 'business',
    kind: 'facility',
    baseCost: 2_600,
    costGrowth: 1.8,
    maxLevel: 5,
    requires: [{ id: 'lift_capacity', level: 2 }],
    effectPerLevel: 80,
    upkeepPerLevel: 70,
    buildMinutes: 4,
    icon: 'rental',
  },
  ski_school: {
    id: 'ski_school',
    group: 'service',
    name: 'Skischule Arvenalp',
    tagline: 'Kurse für Kinder und Erwachsene',
    description:
      'Skilehrerinnen und Skilehrer unterrichten Anfänger und Familien. Kurse sind begrenzt, bringen aber gute Einnahmen und machen das Gebiet für Einsteiger deutlich attraktiver.',
    category: 'business',
    kind: 'facility',
    baseCost: 14_000,
    costGrowth: 1.9,
    maxLevel: 4,
    requires: [
      { id: 'rental', level: 1 },
      { id: 'piste_grooming', level: 1 },
    ],
    effectPerLevel: 40,
    upkeepPerLevel: 180,
    buildMinutes: 6,
    icon: 'school',
  },
  souvenir_shop: {
    id: 'souvenir_shop',
    group: 'service',
    name: 'Souvenirladen',
    tagline: 'Mützen, Postkarten, Bergkäse',
    description:
      'Ein kleiner Laden im Dorf. Vor allem Touristen kaufen Andenken – je zufriedener, desto mehr. Begrenzt durch die Verkaufsfläche.',
    category: 'business',
    kind: 'facility',
    baseCost: 9_000,
    costGrowth: 1.8,
    maxLevel: 4,
    requires: [
      { id: 'restaurant', level: 1 },
      { id: 'marketing', level: 1 },
    ],
    effectPerLevel: 100,
    upkeepPerLevel: 80,
    buildMinutes: 4,
    icon: 'shop',
  },
  workshop: {
    id: 'workshop',
    group: 'technical',
    name: 'Werkstatt',
    tagline: 'Eigene Wartung, weniger Ausfälle',
    description:
      'Eine eigene Werkstatt senkt Wartungs- und Stromkosten aller Anlagen. Ab Stufe 2 steht ein zusätzlicher Bautrupp bereit. Voraussetzung für Servicefahrzeuge.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 18_000,
    costGrowth: 2.0,
    maxLevel: 3,
    requires: [{ id: 'chairlift', level: 1 }],
    effectPerLevel: 0.06,
    upkeepPerLevel: 150,
    buildMinutes: 6,
    icon: 'workshop',
  },
  vehicle_hall: {
    id: 'vehicle_hall',
    group: 'technical',
    name: 'Fahrzeughalle',
    tagline: 'Platz für den Fuhrpark',
    description:
      'Eine beheizte Halle für Pistenfahrzeuge. Jede Stufe schafft Platz für vier weitere Fahrzeuge, und vorgewärmte Maschinen präparieren etwas effizienter. Voraussetzung für die Windenraupe.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 24_000,
    costGrowth: 2.0,
    maxLevel: 3,
    requires: [{ id: 'piste_grooming', level: 2 }],
    effectPerLevel: 4,
    upkeepPerLevel: 120,
    buildMinutes: 8,
    icon: 'garage',
  },
  parking_garage: {
    id: 'parking_garage',
    group: 'technical',
    name: 'Parkhaus Talstation',
    tagline: 'Mehr Platz für Autogäste',
    description:
      'Ein Parkhaus mit drei Ebenen neben der Talstation. Ist der Parkplatz voll, kommen mehr Autogäste an. Die Parkgebühr gilt auch hier.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 180_000,
    costGrowth: 2.1,
    maxLevel: 3,
    requires: [{ id: 'parking', level: 6 }],
    unlock: { visitors: 150_000 },
    effectPerLevel: 1200,
    upkeepPerLevel: 300,
    buildMinutes: 25,
    icon: 'parking',
  },
  groomer_compact: {
    id: 'groomer_compact',
    group: 'vehicle',
    name: 'Pistenraupe kompakt',
    tagline: 'Wendig für leichte Pisten',
    description:
      'Eine zusätzliche Pistenraupe. Mehr Pisten brauchen mehr Präparationsleistung – sonst wirkt der Pflegeplan nur noch teilweise. Lieferung nach kurzer Zeit.',
    category: 'operations',
    kind: 'vehicle',
    baseCost: 6_500,
    costGrowth: 1.35,
    maxLevel: 4,
    requires: [{ id: 'piste_grooming', level: 1 }],
    effectPerLevel: 0.6,
    upkeepPerLevel: 60,
    buildMinutes: 3,
    icon: 'groomer',
  },
  groomer_winch: {
    id: 'groomer_winch',
    group: 'vehicle',
    name: 'Windenraupe',
    tagline: 'Für steile Hänge',
    description:
      'Eine leistungsstarke Pistenraupe mit Seilwinde. Präpariert auch steile rote und schwarze Pisten; ohne sie ist die schwarze Piste doppelt so aufwendig.',
    category: 'operations',
    kind: 'vehicle',
    baseCost: 140_000,
    costGrowth: 1.4,
    maxLevel: 3,
    requires: [
      { id: 'vehicle_hall', level: 1 },
      { id: 'express_lift', level: 1 },
    ],
    effectPerLevel: 1.5,
    upkeepPerLevel: 260,
    buildMinutes: 8,
    icon: 'groomer',
  },
  snowmobile: {
    id: 'snowmobile',
    group: 'vehicle',
    name: 'Motorschlitten Pistendienst',
    tagline: 'Rettung und Kontrolle',
    description:
      'Der Pistendienst kontrolliert Markierungen und hilft bei Stürzen. Jeder Motorschlitten erhöht die Sicherheit (Zufriedenheit) und die Kapazität der Pisten leicht.',
    category: 'operations',
    kind: 'vehicle',
    baseCost: 4_500,
    costGrowth: 1.3,
    maxLevel: 4,
    requires: [{ id: 'chairlift', level: 1 }],
    effectPerLevel: 0.02,
    upkeepPerLevel: 35,
    buildMinutes: 2,
    icon: 'snowmobile',
  },
  service_vehicle: {
    id: 'service_vehicle',
    group: 'vehicle',
    name: 'Servicefahrzeug',
    tagline: 'Mechaniker immer vor Ort',
    description:
      'Ein Geländefahrzeug der Werkstatt. Jeder Wagen senkt Wartungs- und Stromkosten der Anlagen um einige Prozent.',
    category: 'operations',
    kind: 'vehicle',
    baseCost: 22_000,
    costGrowth: 1.35,
    maxLevel: 3,
    requires: [{ id: 'workshop', level: 1 }],
    effectPerLevel: 0.04,
    upkeepPerLevel: 60,
    buildMinutes: 3,
    icon: 'service',
  },
  // ---------------------------------------------------------------- Phase 06: summer offers
  hiking_trails: {
    id: 'hiking_trails',
    group: 'summer',
    name: 'Wanderwege',
    tagline: 'Markierte Wege ab Tal und Mittelstation',
    description:
      'Beschilderte Wanderwege mit Rastplätzen. Im Sommer kommen Spaziergänger und Wanderer; jede Stufe erschliesst weitere Routen und erhöht die Zahl der Gäste, die das Tal aufnehmen kann.',
    category: 'business',
    kind: 'facility',
    baseCost: 25_000,
    costGrowth: 2.0,
    maxLevel: 5,
    requires: [
      { id: 'chairlift', level: 1 },
    ],
    effectPerLevel: 0.35,
    upkeepPerLevel: 60,
    buildMinutes: 5,
    icon: 'trail',
  },
  bike_trails: {
    id: 'bike_trails',
    group: 'summer',
    name: 'Mountainbike-Strecken',
    tagline: 'Flowtrails und Abfahrten',
    description:
      'Mountainbike-Strecken von der Sesselbahn ins Tal. Mountainbiker fahren mit der Bahn hinauf und kaufen ein Sommerticket. Jede Stufe bringt neue Strecken.',
    category: 'business',
    kind: 'facility',
    baseCost: 220_000,
    costGrowth: 2.2,
    maxLevel: 5,
    requires: [
      { id: 'chairlift', level: 1 },
      { id: 'hiking_trails', level: 1 },
    ],
    effectPerLevel: 0.55,
    upkeepPerLevel: 480,
    buildMinutes: 15,
    icon: 'bike',
  },
  bike_rental: {
    id: 'bike_rental',
    group: 'summer',
    name: 'Bike-Verleih & Werkstatt',
    tagline: 'E-Bikes, Helme, Reparaturen',
    description:
      'Verleih von Mountainbikes und E-Bikes an der Talstation. Bringt Umsatz pro Miete und macht das Gebiet für Familien und Ausflügler im Sommer attraktiver.',
    category: 'business',
    kind: 'facility',
    baseCost: 60_000,
    costGrowth: 1.9,
    maxLevel: 4,
    requires: [
      { id: 'bike_trails', level: 1 },
    ],
    effectPerLevel: 70,
    upkeepPerLevel: 200,
    buildMinutes: 6,
    icon: 'bike',
  },
  viewing_platform: {
    id: 'viewing_platform',
    group: 'summer',
    name: 'Aussichtsplattform Gletscherblick',
    tagline: 'Glasboden über dem Abgrund',
    description:
      'Eine Plattform am Gipfel der Gondelbahn. Ganzjährig geöffnet, im Sommer ein Magnet für Ausflügler und Familien. Eintritt pro Besuch.',
    category: 'business',
    kind: 'facility',
    baseCost: 1_800_000,
    costGrowth: 2.1,
    maxLevel: 3,
    requires: [
      { id: 'gondola', level: 1 },
    ],
    effectPerLevel: 300,
    upkeepPerLevel: 2800,
    buildMinutes: 40,
    icon: 'viewpoint',
  },
  summer_toboggan: {
    id: 'summer_toboggan',
    group: 'summer',
    name: 'Sommerrodelbahn',
    tagline: 'Schienenbob durch den Lärchenwald',
    description:
      'Eine Rodelbahn auf Schienen im Tal. Familien und Ausflügler kommen dafür im Sommer; sie nimmt zusätzliche Gäste im Tal auf und verkauft Fahrten.',
    category: 'business',
    kind: 'facility',
    baseCost: 650_000,
    costGrowth: 2.0,
    maxLevel: 4,
    requires: [
      { id: 'chairlift', level: 1 },
      { id: 'restaurant', level: 1 },
    ],
    effectPerLevel: 160,
    upkeepPerLevel: 1300,
    buildMinutes: 30,
    icon: 'toboggan',
  },
  // ---------------------------------------------------------------- Phase 06: safety infrastructure
  weather_station: {
    id: 'weather_station',
    group: 'safety',
    name: 'Wetterstation',
    tagline: 'Messdaten und längere Vorhersage',
    description:
      'Eine eigene Messstation am Berg. Die Wettervorhersage reicht pro Stufe zwei Tage weiter, Beschneiung und Windbetrieb werden genauer geplant (etwas mehr Kunstschnee, weniger Windstopps).',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 85_000,
    costGrowth: 2.4,
    maxLevel: 3,
    requires: [
      { id: 'snowmaking', level: 1 },
    ],
    effectPerLevel: 2,
    upkeepPerLevel: 120,
    buildMinutes: 8,
    icon: 'weather',
  },
  water_reservoir: {
    id: 'water_reservoir',
    group: 'safety',
    name: 'Speichersee',
    tagline: 'Wasser für die Beschneiung',
    description:
      'Ein Speichersee oberhalb der Mittelstation. Die Schneekanonen haben genug Wasser und erzeugen pro Stufe 30 % mehr Schnee, solange es kalt genug ist.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 450_000,
    costGrowth: 2.3,
    maxLevel: 3,
    requires: [
      { id: 'snowmaking', level: 3 },
    ],
    effectPerLevel: 0.3,
    upkeepPerLevel: 450,
    buildMinutes: 25,
    icon: 'reservoir',
  },
  snowmaking_hp: {
    id: 'snowmaking_hp',
    group: 'safety',
    name: 'Hochleistungs-Beschneiung',
    tagline: 'Schneien auch bei Grenztemperaturen',
    description:
      'Moderne Propellermaschinen schneien noch bei rund einem Grad wärmeren Temperaturen und heben die Schneehöhe, die die Beschneiung anstrebt.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 900_000,
    costGrowth: 2.3,
    maxLevel: 3,
    requires: [
      { id: 'water_reservoir', level: 1 },
    ],
    effectPerLevel: 1,
    upkeepPerLevel: 850,
    buildMinutes: 30,
    icon: 'snow',
  },
  wind_protection: {
    id: 'wind_protection',
    group: 'safety',
    name: 'Windschutz Bergbahnen',
    tagline: 'Windschilde und Seilführung',
    description:
      'Windschutzwände an den Stationen und bessere Seilführung. Sessel- und Gondelbahnen verlieren bei Wind und Sturm pro Stufe deutlich weniger Förderleistung.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 300_000,
    costGrowth: 2.2,
    maxLevel: 3,
    requires: [
      { id: 'express_lift', level: 1 },
    ],
    effectPerLevel: 0.18,
    upkeepPerLevel: 260,
    buildMinutes: 15,
    icon: 'wind',
  },
  avalanche_protection: {
    id: 'avalanche_protection',
    group: 'safety',
    name: 'Lawinenverbauung',
    tagline: 'Verbauungen und Sprenganlagen',
    description:
      'Stützverbauungen und Sprenganlagen am Gipfel. Bei erheblicher bis grosser Lawinengefahr bleiben mehr Pisten der oberen Zonen geöffnet.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 1_200_000,
    costGrowth: 2.5,
    maxLevel: 2,
    requires: [
      { id: 'gondola', level: 1 },
    ],
    effectPerLevel: 0.6,
    upkeepPerLevel: 900,
    buildMinutes: 45,
    icon: 'avalanche',
  },
  rescue_station: {
    id: 'rescue_station',
    group: 'safety',
    name: 'Rettungsstation',
    tagline: 'Pistenrettung und Sanität',
    description:
      'Eine besetzte Rettungsstation. Gäste fühlen sich sicherer (Zufriedenheit), schlechtes Wetter schreckt weniger ab, und bei grosser Lawinengefahr bleibt mehr vom Berg offen.',
    category: 'infrastructure',
    kind: 'facility',
    baseCost: 160_000,
    costGrowth: 2.2,
    maxLevel: 3,
    requires: [
      { id: 'snowmobile', level: 1 },
    ],
    effectPerLevel: 0.008,
    upkeepPerLevel: 340,
    buildMinutes: 10,
    icon: 'rescue',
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
  'larch_lift',
  'larch_piste',
  'express_lift',
  'red_piste',
  'gondola',
  'black_piste',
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
  'groomer_compact',
  'groomer_winch',
  'snowmobile',
  'service_vehicle',
  'hiking_trails',
  'bike_trails',
  'bike_rental',
  'viewing_platform',
  'summer_toboggan',
  'weather_station',
  'water_reservoir',
  'snowmaking_hp',
  'wind_protection',
  'avalanche_protection',
  'rescue_station',
];

/** Facilities with a build site (built through construction projects). */
export const isConstructed = (id: UpgradeId): boolean => UPGRADES[id].kind !== 'upgrade';
