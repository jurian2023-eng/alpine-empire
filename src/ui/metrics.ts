import type { FacilityId } from '../game/facilities';
import { formatCHF, formatNumber, formatPercent } from '../game/format';
import type { Economy, UpgradeId } from '../game/types';

export interface Metric {
  label: string;
  format: (eco: Economy) => string;
  value: (eco: Economy) => number;
}

const LIFTS_METRIC: Metric = {
  label: 'Förderleistung gesamt',
  value: (e) => e.liftCapacity,
  format: (e) => `${formatNumber(e.liftCapacity)} P./Std`,
};
const DEMAND: Metric = { label: 'Nachfrage', value: (e) => e.demand, format: (e) => `${formatNumber(e.demand)} /Std` };
const SPEND: Metric = {
  label: 'Umsatz pro Gast',
  value: (e) => e.revenuePerVisitor,
  format: (e) => formatCHF(e.revenuePerVisitor),
};
const COSTS: Metric = { label: 'Betriebskosten', value: (e) => -e.costsPerHour, format: (e) => `${formatCHF(e.costsPerHour)} /Std` };
const SUMMER_GUESTS: Metric = {
  label: 'Sommergäste (Ø Jahr)',
  value: (e) => e.summerVisitors,
  format: (e) => `${formatNumber(e.summerVisitors)} /Std`,
};
const SNOW_QUALITY: Metric = { label: 'Schneequalität (Ø)', value: (e) => e.snowQuality, format: (e) => formatPercent(e.snowQuality) };
const NET: Metric = { label: 'Nettoertrag (Ø Jahr)', value: (e) => e.netPerHour, format: (e) => `${formatCHF(e.netPerHour)} /Std` };
const SATISFACTION: Metric = { label: 'Zufriedenheit', value: (e) => e.satisfaction, format: (e) => formatPercent(e.satisfaction) };
const GROOMING: Metric = {
  label: 'Präparation',
  value: (e) => e.grooming.coverage,
  format: (e) => formatPercent(e.grooming.coverage),
};

/** The headline metric each upgrade improves – shown as "before → after". */
export const PRIMARY: Record<UpgradeId, Metric> = {
  lift_capacity: { label: 'Förderleistung', value: (e) => e.liftCapacity, format: (e) => `${formatNumber(e.liftCapacity)} P./Std` },
  piste_grooming: { label: 'Zufriedenheit', value: (e) => e.satisfaction, format: (e) => formatPercent(e.satisfaction) },
  snowmaking: { label: 'Schneequalität (Ø)', value: (e) => e.snowQuality, format: (e) => formatPercent(e.snowQuality) },
  ticket_office: { label: 'Tageskarte', value: (e) => e.ticketPrice, format: (e) => formatCHF(e.ticketPrice) },
  kiosk: { label: 'Umsatz pro Gast', value: (e) => e.revenuePerVisitor, format: (e) => formatCHF(e.revenuePerVisitor) },
  marketing: { label: 'Nachfrage', value: (e) => e.demand, format: (e) => `${formatNumber(e.demand)} /Std` },
  parking: { label: 'Parkplatz (Autogäste)', value: (e) => e.parkingCapacity, format: (e) => `${formatNumber(e.parkingCapacity)} /Std` },
  chairlift: { label: 'Förderleistung gesamt', value: (e) => e.liftCapacity, format: (e) => `${formatNumber(e.liftCapacity)} P./Std` },
  blue_piste: { label: 'Nachfrage', value: (e) => e.demand, format: (e) => `${formatNumber(e.demand)} /Std` },
  larch_lift: LIFTS_METRIC,
  larch_piste: DEMAND,
  express_lift: LIFTS_METRIC,
  red_piste: DEMAND,
  gondola: LIFTS_METRIC,
  black_piste: DEMAND,
  restaurant: SPEND,
  mountain_hut: SPEND,
  panorama_restaurant: SPEND,
  guesthouse: SPEND,
  hotel: SPEND,
  rental: SPEND,
  ski_school: SPEND,
  souvenir_shop: SPEND,
  workshop: COSTS,
  vehicle_hall: {
    label: 'Fahrzeugplätze',
    value: (e) => e.fleet.slots,
    format: (e) => `${formatNumber(e.fleet.vehicles)} von ${formatNumber(e.fleet.slots)}`,
  },
  parking_garage: { label: 'Parkplatz (Autogäste)', value: (e) => e.parkingCapacity, format: (e) => `${formatNumber(e.parkingCapacity)} /Std` },
  groomer_compact: GROOMING,
  groomer_winch: GROOMING,
  snowmobile: { label: 'Zufriedenheit', value: (e) => e.satisfaction, format: (e) => formatPercent(e.satisfaction) },
  service_vehicle: COSTS,
  hiking_trails: SUMMER_GUESTS,
  bike_trails: SUMMER_GUESTS,
  bike_rental: SPEND,
  viewing_platform: SUMMER_GUESTS,
  summer_toboggan: SUMMER_GUESTS,
  weather_station: NET,
  water_reservoir: SNOW_QUALITY,
  snowmaking_hp: SNOW_QUALITY,
  wind_protection: { label: 'Liftverfügbarkeit (Ø Jahr)', value: (e) => e.liftAvailability, format: (e) => formatPercent(e.liftAvailability) },
  avalanche_protection: { label: 'Offene Pisten (Ø)', value: (e) => e.pisteAvailability, format: (e) => formatPercent(e.pisteAvailability) },
  rescue_station: SATISFACTION,
};

/** Upgrades whose effect is visible at a facility in the world. */
export const FACILITY_OF: Partial<Record<UpgradeId, FacilityId>> = {
  lift_capacity: 'tbar',
  chairlift: 'chairlift',
  blue_piste: 'blue_piste',
  piste_grooming: 'grooming',
  snowmaking: 'snowmaking',
  ticket_office: 'ticket_office',
  kiosk: 'kiosk',
  marketing: 'marketing',
  parking: 'parking',
  larch_lift: 'larch_lift',
  larch_piste: 'larch_piste',
  express_lift: 'express_lift',
  red_piste: 'red_piste',
  gondola: 'gondola',
  black_piste: 'black_piste',
  restaurant: 'restaurant',
  mountain_hut: 'mountain_hut',
  panorama_restaurant: 'panorama_restaurant',
  guesthouse: 'guesthouse',
  hotel: 'hotel',
  rental: 'rental',
  ski_school: 'ski_school',
  souvenir_shop: 'souvenir_shop',
  workshop: 'workshop',
  vehicle_hall: 'vehicle_hall',
  parking_garage: 'parking_garage',
  groomer_compact: 'grooming',
  groomer_winch: 'grooming',
  snowmobile: 'grooming',
  service_vehicle: 'workshop',
  hiking_trails: 'hiking_trails',
  bike_trails: 'bike_trails',
  bike_rental: 'bike_rental',
  viewing_platform: 'viewing_platform',
  summer_toboggan: 'summer_toboggan',
  weather_station: 'weather_station',
  water_reservoir: 'water_reservoir',
  snowmaking_hp: 'snowmaking',
  wind_protection: 'wind_protection',
  avalanche_protection: 'avalanche_protection',
  rescue_station: 'rescue_station',
};
