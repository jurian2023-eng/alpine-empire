import type { FacilityId } from '../game/facilities';
import { formatCHF, formatNumber, formatPercent } from '../game/format';
import type { Economy, UpgradeId } from '../game/types';

export interface Metric {
  label: string;
  format: (eco: Economy) => string;
  value: (eco: Economy) => number;
}

/** The headline metric each upgrade improves – shown as "before → after". */
export const PRIMARY: Record<UpgradeId, Metric> = {
  lift_capacity: { label: 'Förderleistung', value: (e) => e.liftCapacity, format: (e) => `${formatNumber(e.liftCapacity)} P./Std` },
  piste_grooming: { label: 'Zufriedenheit', value: (e) => e.satisfaction, format: (e) => formatPercent(e.satisfaction) },
  snowmaking: { label: 'Schneehöhe (Ziel)', value: (e) => e.snowTarget, format: (e) => `${Math.round(e.snowTarget)} cm` },
  ticket_office: { label: 'Ticketpreis', value: (e) => e.ticketPrice, format: (e) => formatCHF(e.ticketPrice) },
  kiosk: { label: 'Umsatz pro Gast', value: (e) => e.revenuePerVisitor, format: (e) => formatCHF(e.revenuePerVisitor) },
  marketing: { label: 'Nachfrage', value: (e) => e.demand, format: (e) => `${formatNumber(e.demand)} /Std` },
  parking: { label: 'Parkplatz-Kapazität', value: (e) => e.parkingCapacity, format: (e) => `${formatNumber(e.parkingCapacity)} /Std` },
  chairlift: { label: 'Förderleistung gesamt', value: (e) => e.liftCapacity, format: (e) => `${formatNumber(e.liftCapacity)} P./Std` },
  blue_piste: { label: 'Nachfrage', value: (e) => e.demand, format: (e) => `${formatNumber(e.demand)} /Std` },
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
};
