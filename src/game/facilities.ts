import { UPGRADES } from './config/upgrades';
import { computeEconomy, computeSteadyEconomy } from './economy';
import { economyModifiers, forecastModifiers } from './management';
import { cloneState } from './state';
import { currentConditions } from './world';
import type { Economy, GameState, UpgradeId } from './types';
import { getUpgradeInfo, type UpgradeInfo } from './upgrades';

/**
 * Facilities are the things the player can tap in the world. Each one maps to
 * the upgrade that improves it (or none for the valley station, which shows
 * the overall operation). Decorative buildings are not facilities.
 */
export const FACILITY_IDS = [
  'talstation',
  'tbar',
  'chairlift',
  'beginner_piste',
  'blue_piste',
  'grooming',
  'snowmaking',
  'ticket_office',
  'kiosk',
  'marketing',
  'parking',
  // Phase 04 – every new facility has its own build site in the world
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
  // Phase 06 – summer offers and safety infrastructure
  'hiking_trails',
  'bike_trails',
  'bike_rental',
  'viewing_platform',
  'summer_toboggan',
  'weather_station',
  'water_reservoir',
  'wind_protection',
  'avalanche_protection',
  'rescue_station',
] as const;

export type FacilityId = (typeof FACILITY_IDS)[number];

export interface FacilityDefinition {
  id: FacilityId;
  name: string;
  /** Kind of installation, shown as subtitle. */
  type: string;
  upgrade: UpgradeId | null;
}

export const FACILITIES: Record<FacilityId, FacilityDefinition> = {
  talstation: { id: 'talstation', name: 'Talstation Arvenalp', type: 'Betriebszentrale', upgrade: null },
  tbar: { id: 'tbar', name: 'Schlepplift Arvenhang', type: 'Schlepplift', upgrade: 'lift_capacity' },
  chairlift: { id: 'chairlift', name: '4er-Sesselbahn Schwarzgrat', type: 'Vierersesselbahn', upgrade: 'chairlift' },
  beginner_piste: { id: 'beginner_piste', name: 'Anfängerpiste Arvenhang', type: 'Übungspiste', upgrade: 'piste_grooming' },
  blue_piste: { id: 'blue_piste', name: 'Blaue Piste Schwarzgrat', type: 'Piste · leicht (blau)', upgrade: 'blue_piste' },
  grooming: { id: 'grooming', name: 'Pistenpräparation', type: 'Pistenfahrzeuge', upgrade: 'piste_grooming' },
  snowmaking: { id: 'snowmaking', name: 'Beschneiungsanlage', type: 'Schneekanonen', upgrade: 'snowmaking' },
  ticket_office: { id: 'ticket_office', name: 'Ticketkasse', type: 'Verkauf', upgrade: 'ticket_office' },
  kiosk: { id: 'kiosk', name: 'Kiosk an der Talstation', type: 'Gastronomie', upgrade: 'kiosk' },
  marketing: { id: 'marketing', name: 'Marketing', type: 'Werbung', upgrade: 'marketing' },
  parking: { id: 'parking', name: 'Parkplatz', type: 'Zufahrt', upgrade: 'parking' },
  larch_lift: { id: 'larch_lift', name: '4er-Sesselbahn Lärchenhang', type: 'Vierersesselbahn', upgrade: 'larch_lift' },
  larch_piste: { id: 'larch_piste', name: 'Blaue Piste Lärchenhang', type: 'Piste · leicht (blau)', upgrade: 'larch_piste' },
  express_lift: { id: 'express_lift', name: '6er-Sesselbahn Arvenhorn-Express', type: 'Sechsersesselbahn', upgrade: 'express_lift' },
  red_piste: { id: 'red_piste', name: 'Rote Piste Arvenhorn', type: 'Piste · mittel (rot)', upgrade: 'red_piste' },
  gondola: { id: 'gondola', name: 'Gondelbahn Gletscherhorn', type: 'Kabinenbahn', upgrade: 'gondola' },
  black_piste: { id: 'black_piste', name: 'Schwarze Piste Gletscherhorn', type: 'Piste · schwer (schwarz)', upgrade: 'black_piste' },
  restaurant: { id: 'restaurant', name: 'Restaurant Talstation', type: 'Gastronomie', upgrade: 'restaurant' },
  mountain_hut: { id: 'mountain_hut', name: 'Berghütte Schwarzgrat', type: 'Gastronomie am Berg', upgrade: 'mountain_hut' },
  panorama_restaurant: { id: 'panorama_restaurant', name: 'Panorama-Restaurant', type: 'Gastronomie am Gipfel', upgrade: 'panorama_restaurant' },
  guesthouse: { id: 'guesthouse', name: 'Gästehaus Arvenblick', type: 'Unterkunft', upgrade: 'guesthouse' },
  hotel: { id: 'hotel', name: 'Hotel Edelweiss', type: 'Unterkunft', upgrade: 'hotel' },
  rental: { id: 'rental', name: 'Skiverleih', type: 'Dienstleistung', upgrade: 'rental' },
  ski_school: { id: 'ski_school', name: 'Skischule Arvenalp', type: 'Dienstleistung', upgrade: 'ski_school' },
  souvenir_shop: { id: 'souvenir_shop', name: 'Souvenirladen', type: 'Dienstleistung', upgrade: 'souvenir_shop' },
  workshop: { id: 'workshop', name: 'Werkstatt', type: 'Technik', upgrade: 'workshop' },
  vehicle_hall: { id: 'vehicle_hall', name: 'Fahrzeughalle', type: 'Fuhrpark', upgrade: 'vehicle_hall' },
  parking_garage: { id: 'parking_garage', name: 'Parkhaus Talstation', type: 'Zufahrt', upgrade: 'parking_garage' },
  hiking_trails: { id: 'hiking_trails', name: 'Wanderwege Arvenalp', type: 'Sommerangebot', upgrade: 'hiking_trails' },
  bike_trails: { id: 'bike_trails', name: 'Bike-Strecken Schwarzgrat', type: 'Sommerangebot', upgrade: 'bike_trails' },
  bike_rental: { id: 'bike_rental', name: 'Bike-Verleih', type: 'Sommerangebot', upgrade: 'bike_rental' },
  viewing_platform: { id: 'viewing_platform', name: 'Aussichtsplattform Gletscherblick', type: 'Ausflugsziel am Gipfel', upgrade: 'viewing_platform' },
  summer_toboggan: { id: 'summer_toboggan', name: 'Sommerrodelbahn Lärchenwald', type: 'Sommerangebot', upgrade: 'summer_toboggan' },
  weather_station: { id: 'weather_station', name: 'Wetterstation', type: 'Sicherheit', upgrade: 'weather_station' },
  water_reservoir: { id: 'water_reservoir', name: 'Speichersee', type: 'Beschneiung', upgrade: 'water_reservoir' },
  wind_protection: { id: 'wind_protection', name: 'Windschutz Bergbahnen', type: 'Sicherheit', upgrade: 'wind_protection' },
  avalanche_protection: { id: 'avalanche_protection', name: 'Lawinenverbauung', type: 'Sicherheit', upgrade: 'avalanche_protection' },
  rescue_station: { id: 'rescue_station', name: 'Rettungsstation', type: 'Sicherheit', upgrade: 'rescue_station' },
};

export function isFacilityId(value: unknown): value is FacilityId {
  return typeof value === 'string' && (FACILITY_IDS as readonly string[]).includes(value);
}

export interface FacilityReport {
  def: FacilityDefinition;
  /** false for a facility that has not been built yet (level 0 of a 'facility' upgrade). */
  built: boolean;
  upgrade: UpgradeInfo | null;
  economy: Economy;
  /** Operating costs per hour caused by this facility's levels (marginal). */
  upkeepPerHour: number;
  /** Long-term net income per hour attributable to the facility's levels. */
  contributionPerHour: number;
}

/** Pure report for the facility info sheet. */
export function facilityReport(state: GameState, id: FacilityId): FacilityReport {
  const def = FACILITIES[id];
  // The same management effects on both sides isolate the facility itself.
  const mods = economyModifiers(state);
  const lasting = forecastModifiers(state);
  const cond = currentConditions(state, mods);
  const economy = computeEconomy(state, mods, cond);
  if (!def.upgrade) {
    return { def, built: true, upgrade: null, economy, upkeepPerHour: economy.costsPerHour, contributionPerHour: economy.netPerHour };
  }
  const upgradeId = def.upgrade;
  const level = state.upgrades[upgradeId];
  const without = cloneState(state);
  without.upgrades[upgradeId] = 0;
  const upkeepPerHour = level > 0 ? economy.costsPerHour - computeEconomy(without, mods, currentConditions(without, mods)).costsPerHour : 0;
  const contributionPerHour = level > 0 ? computeSteadyEconomy(state, lasting).netPerHour - computeSteadyEconomy(without, lasting).netPerHour : 0;
  return {
    def,
    built: UPGRADES[upgradeId].kind === 'upgrade' || level > 0,
    upgrade: getUpgradeInfo(state, upgradeId),
    economy,
    upkeepPerHour,
    contributionPerHour,
  };
}
