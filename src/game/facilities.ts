import { UPGRADES } from './config/upgrades';
import { computeEconomy, computeSteadyEconomy } from './economy';
import { cloneState } from './state';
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
  const economy = computeEconomy(state);
  if (!def.upgrade) {
    return { def, built: true, upgrade: null, economy, upkeepPerHour: economy.costsPerHour, contributionPerHour: economy.netPerHour };
  }
  const upgradeId = def.upgrade;
  const level = state.upgrades[upgradeId];
  const without = cloneState(state);
  without.upgrades[upgradeId] = 0;
  const upkeepPerHour = level > 0 ? economy.costsPerHour - computeEconomy(without).costsPerHour : 0;
  const contributionPerHour = level > 0 ? computeSteadyEconomy(state).netPerHour - computeSteadyEconomy(without).netPerHour : 0;
  return {
    def,
    built: UPGRADES[upgradeId].kind === 'upgrade' || level > 0,
    upgrade: getUpgradeInfo(state, upgradeId),
    economy,
    upkeepPerHour,
    contributionPerHour,
  };
}
