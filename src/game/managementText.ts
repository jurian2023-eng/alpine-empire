import {
  AUTOPILOT,
  CHANNELS,
  MAINTENANCE,
  MANAGERS,
  PROGRAMS,
  STAFF_GROUPS,
  type AutopilotPermissionId,
  type Channel,
  type Effects,
  type MaintenancePlanId,
  type ManagerId,
  type ProgramId,
  type StaffGroupId,
  type UnlockRule,
} from './config/staff';
import { UPGRADES } from './config/upgrades';
import { EVENTS, type EventId } from './config/world';
import { formatCHF, formatDuration, formatNumber } from './format';
import type { ManagementLogEntry, UpgradeId } from './types';

/**
 * German sentences for the management log and the CEO report. The log keeps
 * only data (ids, numbers, reason codes), so texts can change without
 * touching saves.
 */
export interface LogText {
  title: string;
  /** Why – one sentence. */
  reason: string;
  /** Strategy in force when the decision was taken. */
  strategy: string;
}

/** Sentence end after a text that may already end with an abbreviation dot («Std.»). */
const end = (text: string) => (text.endsWith('.') ? text : `${text}.`);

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
    case 'event':
      return EVENTS[entry.target as EventId]?.name ?? entry.target;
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
    case 'event':
      title = `Veranstaltung «${EVENTS[entry.target as EventId]?.name ?? entry.target}» geplant (${formatCHF(entry.cost)})`;
      break;
  }
  let reason: string;
  switch (entry.reason) {
    case 'payback':
      reason = end(`Rechnet sich laut Prognose nach ${formatDuration(Math.max(60, entry.value * 3600))}`);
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
      reason = `Ziel ${Math.round(entry.value * 100)} %: zufriedenere Gäste bei mindestens ${Math.round(AUTOPILOT.satisfactionPriceShare * 100)} % des besten Gewinns.`;
      break;
    case 'plan':
      reason = 'Bestes Verhältnis von Wartungskosten und Liftverfügbarkeit laut Prognose.';
      break;
    case 'full_build':
      reason = `Gebietsausbau: noch ${formatNumber(Math.max(0, entry.value))} erlaubte Stufen offen; das Gebiet bleibt im Jahresmittel profitabel.`;
      break;
    case 'event':
      reason = `Erwarteter Mehrertrag ${formatCHF(Math.max(0, entry.value))} laut Prognose, mehr als die Kosten.`;
      break;
  }
  return { title, reason, strategy };
}

// ------------------------------------------------------------ effects

/** Label and kind of every effect channel (relative change or points). */
export const CHANNEL_TEXT: Record<Channel, { label: string; points?: boolean }> = {
  demand: { label: 'Nachfrage' },
  liftCapacity: { label: 'Förderleistung der Lifte' },
  satisfaction: { label: 'Zufriedenheit', points: true },
  costs: { label: 'Betriebskosten' },
  energy: { label: 'Energiekosten' },
  maintenance: { label: 'Wartungskosten' },
  vehicles: { label: 'Fahrzeugkosten' },
  goods: { label: 'Warenkosten' },
  snowmaking: { label: 'Beschneiungskosten' },
  grooming: { label: 'Präparationsleistung' },
  snowQuality: { label: 'Schneequalität', points: true },
  gastronomy: { label: 'Kapazität Gastronomie' },
  lodging: { label: 'Kapazität Unterkünfte' },
  services: { label: 'Kapazität Verleih, Skischule, Laden' },
  pisteCapacity: { label: 'Pistenkapazität' },
  constructionSpeed: { label: 'Baugeschwindigkeit' },
  reliability: { label: 'Zustand der Anlagen', points: true },
};

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±');

/** «Förderleistung der Lifte +6 %», «Zufriedenheit +0,5 Pkt.» */
export function effectText(channel: Channel, value: number): string {
  const t = CHANNEL_TEXT[channel];
  const abs = Math.abs(value) * 100;
  const num = abs >= 10 || Number.isInteger(abs) ? Math.round(abs).toString() : abs.toFixed(1).replace('.', ',');
  return `${t.label} ${sign(value)}${num}${t.points ? ' Pkt.' : ' %'}`;
}

/** Effects (optionally scaled) as a list of texts, in channel order; tiny values are left out. */
export function effectsText(effects: Effects | Partial<Record<Channel, number>>, scale = 1): string[] {
  const out: string[] = [];
  for (const ch of CHANNELS) {
    const v = (effects[ch] ?? 0) * scale;
    if (Math.abs(v) >= 0.0005) out.push(effectText(ch, v));
  }
  return out;
}

export function unlockText(rule: UnlockRule): string {
  switch (rule.kind) {
    case 'level':
      return rule.level === 1 ? `${UPGRADES[rule.id].name} gebaut` : `${UPGRADES[rule.id].name} Stufe ${rule.level}`;
    case 'reputation':
      return `Ruf ${rule.value}`;
    case 'upgradesBought':
      return `${formatNumber(rule.value)} Ausbauten`;
    case 'revenue':
      return `${formatCHF(rule.value)} Umsatz gesamt`;
    case 'managers':
      return `${rule.value} Abteilungsleitungen besetzt`;
  }
}

export const PERMISSION_TEXT: Record<AutopilotPermissionId, { label: string; hint: string }> = {
  upgrade_existing: { label: 'Bestehende Anlagen ausbauen', hint: 'Stufen von Liften, Pisten, Gebäuden und Ausbauten' },
  hire_staff: { label: 'Personal einstellen', hint: 'Zusätzliche Mitarbeitende in Abteilungen mit Leitung' },
  train_staff: { label: 'Weiterbildungen starten', hint: 'Schulungen und Führungsseminare' },
  maintenance: { label: 'Wartung optimieren', hint: 'Wartungsplan wählen (Technischer Leiter)' },
  pricing: { label: 'Ticketpreise anpassen', hint: 'In kleinen Schritten (Marketing- oder Finanzleitung)' },
  vehicles: { label: 'Fahrzeuge kaufen', hint: 'Pistenraupen, Motorschlitten, Servicefahrzeuge' },
  buildings: { label: 'Neue Gebäude bauen', hint: 'Gastronomie, Unterkünfte, Service, Technik (mit Bauleiter)' },
  lifts: { label: 'Neue Lifte bauen', hint: 'Mit Liftmanager und Bauleiter' },
  pistes: { label: 'Neue Pisten anlegen', hint: 'Mit Pistenmanager und Bauleiter' },
  summer_offers: { label: 'Sommerangebote bauen und ausbauen', hint: 'Wanderwege, Bike, Rodelbahn, Plattform (Marketingleitung, Bauleiter)' },
  safety: { label: 'Sicherheit und Beschneiung', hint: 'Wetterstation, Speichersee, Windschutz, Lawinenschutz, Rettung' },
  events: { label: 'Veranstaltungen organisieren', hint: 'Nur wenn sie sich laut Prognose lohnen (Marketingleitung)' },
};
