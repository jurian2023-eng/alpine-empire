import type { UpgradeForecast } from '../game/analysis';
import { UPGRADES } from '../game/config/upgrades';
import { formatCHF, formatDuration, formatNumber } from '../game/format';
import type { Bottleneck, Economy } from '../game/types';
import type { UpgradeInfo } from '../game/upgrades';

/**
 * Plain-language explanations. Every sentence is built from the same numbers
 * the simulation uses, so text and calculation can never contradict.
 */

export const BOTTLENECK_LABEL: Record<Bottleneck, string> = {
  lift: 'Lifte (Förderleistung)',
  parking: 'Parkplatz',
  demand: 'Nachfrage',
};

/** One-sentence description of the current bottleneck. */
export function bottleneckSentence(eco: Economy): string {
  const n = formatNumber;
  if (eco.bottleneck === 'lift') {
    return `Die Lifte sind der Engpass: ${n(eco.potentialDemand)} Gäste/Std möchten kommen, befördert werden ${n(eco.visitorsPerHour)}. Wartezeit ca. ${Math.round(eco.waitMinutes)} Min. – ${n(eco.lostToWaiting + eco.lostAtLift)} Gäste/Std bleiben deshalb weg.`;
  }
  if (eco.bottleneck === 'parking') {
    return `Der Parkplatz ist der Engpass: Er fasst ${n(eco.parkingCapacity)} Autogäste/Std – ${n(eco.lostAtParking)} Gäste/Std finden keinen Platz und fahren wieder.`;
  }
  return `Die Nachfrage ist der Engpass: ${n(eco.demand)} Gäste/Std möchten kommen, die Anlagen könnten ${n(eco.capacity)} befördern. Mehr Gäste bringen Ruf, Marketing, Pisten und ein faires Preis-Leistungs-Verhältnis.`;
}

/** What to do about the bottleneck (short). */
export function bottleneckAdvice(eco: Economy): string {
  if (eco.bottleneck === 'lift') return 'Förderleistung erhöhen (Schlepplift, Sesselbahn) oder den Preis leicht anheben.';
  if (eco.bottleneck === 'parking') return 'Parkplatz erweitern.';
  return 'Nachfrage steigern: Marketing, Pistenqualität, neue Pisten, Ruf.';
}

/** Why a forecast looks the way it does – especially when it is negative. */
export function forecastExplanation(f: UpgradeForecast): string | null {
  const n = formatNumber;
  const b = f.before;
  switch (f.reason) {
    case 'pays_off':
      return null;
    case 'max_level':
      return null;
    case 'demand_limited':
      return f.id === 'parking'
        ? `Kein zusätzlicher Gast: Langfristig kommen nur ${n(b.carGuestsPerHour)} Autogäste/Std, der Parkplatz fasst schon ${n(b.parkingCapacity)}. Die Nachfrage ist der Engpass – der Ausbau kostet nur zusätzlichen Betrieb (${formatCHF(f.deltaCosts)}/Std).`
        : `Kein zusätzlicher Gast: Langfristig möchten nur ${n(b.demand)} Gäste/Std kommen, die Lifte schaffen schon ${n(b.liftCapacity)}. Die Nachfrage ist der Engpass – der Ausbau kostet nur zusätzlichen Betrieb (${formatCHF(f.deltaCosts)}/Std).`;
    case 'lift_limited':
      return `Langfristig möchten mehr Gäste kommen (+${n(Math.max(0, f.deltaDemand))}/Std), aber die Lifte sind voll (${n(b.liftCapacity)}/Std). Das verlängert nur die Warteschlangen.`;
    case 'parking_limited':
      return `Mehr Gäste möchten kommen, aber der Parkplatz ist voll (${n(b.parkingCapacity)} Autogäste/Std).`;
    case 'costs_exceed':
      return `Die Wirkung ist kleiner als die zusätzlichen Betriebskosten von ${formatCHF(f.deltaCosts)}/Std.`;
    case 'needs_partner':
      return `Die Bahn befördert erst Gäste, wenn an ihrer Bergstation eine Piste beginnt. Bis dahin entstehen nur Betriebskosten (${formatCHF(f.deltaCosts)}/Std).`;
  }
}

/** "Pays off after …" line for forecasts that need another upgrade first. */
export function enablerSentence(f: UpgradeForecast): string | null {
  if (f.reason === 'pays_off' || f.reason === 'max_level') return null;
  if (f.enabler) return `Lohnt sich nach: ${UPGRADES[f.enabler].name}.`;
  if (f.reason === 'demand_limited') return 'Lohnt sich erst, wenn deutlich mehr Gäste kommen möchten.';
  if (f.reason === 'lift_limited') return 'Lohnt sich erst mit mehr Förderleistung.';
  if (f.reason === 'parking_limited') return 'Lohnt sich erst mit einem grösseren Parkplatz.';
  return null;
}

export function paybackText(hours: number | null): string {
  if (hours === null) return 'nicht absehbar';
  if (hours < 1 / 60) return 'sofort';
  return formatDuration(hours * 3600);
}

/** Unmet unlock conditions in one line ("Sesselbahn Stufe 1 · Ruf 70 % (jetzt 62 %)"). */
export function requirementText(info: UpgradeInfo): string {
  return info.unmet
    .map((u) => {
      if (u.kind === 'level') return `${UPGRADES[u.id].name}${u.level > 1 ? ` Stufe ${u.level}` : ''}`;
      if (u.kind === 'reputation') return `Ruf ${u.value} % (jetzt ${Math.floor(u.have)} %)`;
      return `${formatNumber(u.value)} Gäste insgesamt (jetzt ${formatNumber(Math.floor(u.have))})`;
    })
    .join(' · ');
}
