import { AUTOPILOT, MAINTENANCE, MANAGERS, PROGRAMS, STAFF_GROUPS, type MaintenancePlanId, type ManagerId, type ProgramId, type StaffGroupId } from './config/staff';
import { UPGRADES } from './config/upgrades';
import { formatCHF, formatDuration, formatNumber } from './format';
import type { ManagementLogEntry, UpgradeId } from './types';

/**
 * German sentences for the management log and the CEO report. The log keeps
 * only data (ids, numbers, reason codes), so texts can change without
 * touching saves.
 */
export interface LogText {
  title: string;
  reason: string;
}

function targetName(entry: ManagementLogEntry): string {
  switch (entry.action) {
    case 'upgrade':
      return UPGRADES[entry.target as UpgradeId]?.name ?? entry.target;
    case 'hire':
      return STAFF_GROUPS[entry.target as StaffGroupId]?.name ?? entry.target;
    case 'training':
      if (entry.target in PROGRAMS) return PROGRAMS[entry.target as ProgramId].name;
      return `Führungsseminar ${MANAGERS[entry.target as ManagerId]?.name ?? entry.target}`;
    case 'plan':
      return MAINTENANCE.plans[entry.target as MaintenancePlanId]?.name ?? entry.target;
    case 'price':
      return 'Tageskarte';
  }
}

export function describeLogEntry(entry: ManagementLogEntry): LogText {
  const name = targetName(entry);
  const strategy = AUTOPILOT.strategies[entry.strategy]?.name ?? '';
  let title: string;
  switch (entry.action) {
    case 'upgrade': {
      const def = UPGRADES[entry.target as UpgradeId];
      const what = def?.kind === 'vehicle' ? 'bestellt' : def?.kind === 'facility' && entry.amount === 1 ? 'Bau beauftragt' : `Ausbau auf Stufe ${entry.amount}`;
      title = `${name}: ${what} (${formatCHF(entry.cost)})`;
      break;
    }
    case 'hire':
      title = `${entry.amount} × ${name} eingestellt (${formatCHF(entry.cost)})`;
      break;
    case 'training':
      title = `${name} Stufe ${entry.amount} gestartet (${formatCHF(entry.cost)})`;
      break;
    case 'price':
      title = `Ticketpreis auf ${Math.round(entry.amount * 100)} % des Richtpreises gesetzt`;
      break;
    case 'plan':
      title = `Wartungsplan «${name}» gewählt`;
      break;
  }
  let reason: string;
  switch (entry.reason) {
    case 'payback':
      reason = `Rechnet sich laut Prognose nach ${formatDuration(Math.max(60, entry.value * 3600))}.`;
      break;
    case 'growth':
      reason = `Bringt laut Prognose ${formatNumber(Math.max(0, entry.value))} Gäste pro Stunde mehr.`;
      break;
    case 'satisfaction':
      reason = `Hebt die Zufriedenheit laut Prognose um ${(entry.value * 100).toFixed(1)} Prozentpunkte.`;
      break;
    case 'price_profit':
      reason = `Ziel ${Math.round(entry.value * 100)} %: höchster Gewinn laut Prognose, schrittweise angepasst.`;
      break;
    case 'price_growth':
      reason = `Ziel ${Math.round(entry.value * 100)} %: mehr Gäste bei mindestens 90 % des besten Gewinns.`;
      break;
    case 'price_satisfaction':
      reason = `Ziel ${Math.round(entry.value * 100)} %: zufriedenere Gäste bei mindestens 80 % des besten Gewinns.`;
      break;
    case 'plan':
      reason = 'Bestes Verhältnis von Wartungskosten und Liftverfügbarkeit laut Prognose.';
      break;
  }
  return { title, reason: `${reason} Strategie: ${strategy}.` };
}
