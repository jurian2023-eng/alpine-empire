/**
 * Guest groups (segments) of the aggregate guest simulation.
 *
 * Every hour a market of potential day guests exists. Each segment decides
 * independently whether the resort is worth the trip: attractiveness of the
 * offer, reputation, marketing reach, snow, the ticket price relative to the
 * offer and the expected waiting time at the lifts all play a role.
 * The 3D skiers only *represent* these numbers – they are never counted.
 */
export const SEGMENT_IDS = ['beginners', 'families', 'intermediate', 'experts', 'tourists'] as const;
export type SegmentId = (typeof SEGMENT_IDS)[number];

export interface SegmentDefinition {
  id: SegmentId;
  label: string;
  /** Short description of needs (UI). */
  needs: string;
  /** Share of the base market (sums to 1). */
  share: number;
  /**
   * Price elasticity: demand factor = priceFactor^-elasticity. Values above 1
   * mean a price rise loses more guests than it earns per guest.
   */
  elasticity: number;
  /** Base attractiveness of today's offer (1 = fully served). */
  baseAttraction: number;
  /** Attraction gained once the chairlift exists. */
  chairliftAttraction: number;
  /** Attraction gained per level of the blue piste. */
  bluePisteAttraction: number;
  /** Attraction of each further piste by difficulty (level 1; +30 % per further level). */
  pisteAttraction: { blue: number; red: number; black: number };
  /** How strongly marketing reaches this group (multiplies marketing effect). */
  marketingReach: number;
  /** Demand loss from poor snow: demand × (1 − snowSensitivity × (1 − quality)). */
  snowSensitivity: number;
  /** How strongly waiting at the lifts deters and annoys (1 = average). */
  waitSensitivity: number;
  /** How strongly a high price lowers satisfaction (1 = average). */
  priceSensitivity: number;
  /** Kiosk spending relative to the average guest. */
  kioskFactor: number;
  /** Share of guests arriving by car (rest by bus/train, no parking needed). */
  carShare: number;
  /** Satisfaction bonus/malus of the group with the current offer (base). */
  baseSatisfaction: number;
  /** Extra satisfaction from groomed pistes per grooming level. */
  groomingWeight: number;
  /** Extra satisfaction from the chairlift (comfort) and blue piste (variety). */
  comfortWeight: number;
  varietyWeight: number;
  /** Average hours on the slopes (visual estimate for the 3D world). */
  stayHours: number;
  /**
   * Share of the group that stays on the valley T-bar and the practice slope
   * once mountain lifts exist (the rest rides the mountain lifts).
   */
  valleyShare: number;
}

export const SEGMENTS: Record<SegmentId, SegmentDefinition> = {
  beginners: {
    id: 'beginners',
    label: 'Anfänger',
    needs: 'Gepflegte Übungspiste, Skischule, Skiverleih, günstige Preise',
    share: 0.28,
    elasticity: 1.3,
    baseAttraction: 1.1,
    chairliftAttraction: 0.04,
    bluePisteAttraction: 0.05,
    pisteAttraction: { blue: 0.05, red: 0, black: 0 },
    marketingReach: 1.0,
    snowSensitivity: 0.4,
    waitSensitivity: 1.2,
    priceSensitivity: 1.2,
    kioskFactor: 0.9,
    carShare: 0.7,
    baseSatisfaction: 0.03,
    groomingWeight: 0.06,
    comfortWeight: 0.6,
    varietyWeight: 0.5,
    stayHours: 0.14,
    valleyShare: 0.85,
  },
  families: {
    id: 'families',
    label: 'Familien',
    needs: 'Restaurant, leichte Pisten, Parkplätze, faire Preise',
    share: 0.26,
    elasticity: 1.5,
    baseAttraction: 1.0,
    chairliftAttraction: 0.1,
    bluePisteAttraction: 0.12,
    pisteAttraction: { blue: 0.12, red: 0.03, black: 0 },
    marketingReach: 1.1,
    snowSensitivity: 0.45,
    waitSensitivity: 1.3,
    priceSensitivity: 1.4,
    kioskFactor: 1.4,
    carShare: 0.9,
    baseSatisfaction: 0,
    groomingWeight: 0.05,
    comfortWeight: 1.0,
    varietyWeight: 1.0,
    stayHours: 0.16,
    valleyShare: 0.45,
  },
  intermediate: {
    id: 'intermediate',
    label: 'Fortgeschrittene',
    needs: 'Mehr Pisten, rote Abfahrten, schnelle Lifte, guter Schnee',
    share: 0.22,
    elasticity: 1.0,
    baseAttraction: 0.85,
    chairliftAttraction: 0.16,
    bluePisteAttraction: 0.2,
    pisteAttraction: { blue: 0.14, red: 0.35, black: 0.06 },
    marketingReach: 0.9,
    snowSensitivity: 0.5,
    waitSensitivity: 1.0,
    priceSensitivity: 0.9,
    kioskFactor: 1.0,
    carShare: 0.7,
    baseSatisfaction: -0.02,
    groomingWeight: 0.05,
    comfortWeight: 1.0,
    varietyWeight: 1.4,
    stayHours: 0.15,
    valleyShare: 0.1,
  },
  experts: {
    id: 'experts',
    label: 'Erfahrene',
    // A small group until red and black pistes (Phase 04) offer demanding terrain.
    needs: 'Rote und schwarze Pisten, Schneequalität, Windenraupe',
    share: 0.1,
    elasticity: 0.8,
    baseAttraction: 0.45,
    chairliftAttraction: 0.15,
    bluePisteAttraction: 0.05,
    pisteAttraction: { blue: 0.03, red: 0.45, black: 0.6 },
    marketingReach: 0.6,
    snowSensitivity: 0.7,
    waitSensitivity: 1.1,
    priceSensitivity: 0.7,
    kioskFactor: 0.8,
    carShare: 0.65,
    baseSatisfaction: -0.08,
    groomingWeight: 0.06,
    comfortWeight: 0.8,
    varietyWeight: 0.6,
    stayHours: 0.12,
    valleyShare: 0.03,
  },
  tourists: {
    id: 'tourists',
    label: 'Touristen',
    needs: 'Gondelbahn, Hotel, Gastronomie, Ruf und Werbung – Preis zweitrangig',
    share: 0.14,
    elasticity: 0.5,
    baseAttraction: 0.8,
    chairliftAttraction: 0.2,
    bluePisteAttraction: 0.08,
    pisteAttraction: { blue: 0.06, red: 0.06, black: 0.03 },
    marketingReach: 1.5,
    snowSensitivity: 0.35,
    waitSensitivity: 0.8,
    priceSensitivity: 0.5,
    kioskFactor: 1.6,
    carShare: 0.3,
    baseSatisfaction: 0.02,
    groomingWeight: 0.04,
    comfortWeight: 1.4,
    varietyWeight: 0.8,
    stayHours: 0.18,
    valleyShare: 0.3,
  },
};
