import { formatNumber as n } from './format';
import type { Economy, GameState } from './types';

/**
 * Processes that run automatically – the resort never needs the player's
 * attention to keep operating. This list is the place where future managers
 * and staff (later phases) will hook in: each process can get an operator
 * that modifies the economy via EconomyModifiers.
 */
export interface OperationStatus {
  id: 'lifts' | 'tickets' | 'grooming' | 'snowmaking' | 'kiosk' | 'parking' | 'marketing';
  label: string;
  active: boolean;
  detail: string;
}


export function operations(state: GameState, eco: Economy): OperationStatus[] {
  const u = state.upgrades;
  return [
    { id: 'lifts', label: 'Liftbetrieb', active: true, detail: `${n(eco.visitorsPerHour)} Gäste/Std befördert, Wartezeit ca. ${Math.round(eco.waitMinutes)} Min.` },
    { id: 'tickets', label: 'Ticketverkauf', active: true, detail: `Tageskarte CHF ${n(eco.ticketPrice)}` },
    { id: 'grooming', label: 'Pistenpräparation', active: u.piste_grooming > 0, detail: u.piste_grooming > 0 ? `Stufe ${u.piste_grooming}, jede Nacht` : 'Noch keine Pistenraupe' },
    { id: 'snowmaking', label: 'Beschneiung', active: u.snowmaking > 0, detail: u.snowmaking > 0 ? `+${u.snowmaking * 9} cm Schnee` : 'Keine Schneekanonen' },
    { id: 'kiosk', label: 'Kiosk', active: u.kiosk > 0, detail: u.kiosk > 0 ? `CHF ${eco.kioskSpend.toFixed(1)} pro Gast` : 'Noch nicht gebaut' },
    { id: 'parking', label: 'Parkplatz', active: true, detail: eco.parkingFee > 0 ? `Gebühr CHF ${eco.parkingFee.toFixed(2)} pro Autogast` : 'Gratis-Parkplatz' },
    { id: 'marketing', label: 'Marketing', active: u.marketing > 0, detail: u.marketing > 0 ? `Kampagnenstufe ${u.marketing}` : 'Keine Kampagnen' },
  ];
}
