import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { SEASON_NAMES, SNOW } from '../../game/config/world';
import { formatNumber, formatPercent } from '../../game/format';
import { calendarAt } from '../../game/world';
import { Icon } from './Icon';

const OPERATION = { winter: 'Winterbetrieb', spring: 'Frühlingsbetrieb', summer: 'Sommerbetrieb', autumn: 'Herbstbetrieb' } as const;

/** Compact status line shown on the resort tab – explains the bottleneck. */
export function ResortStatus() {
  const eco = useAppStore((s) => s.economy);
  const firstUpgradeDone = useAppStore((s) => s.game.tutorial.firstUpgradeDone);
  const season = useAppStore((s) => calendarAt(s.game.world, s.game.simTime).season);
  const machineMonth = useAppStore((s) => SNOW.machineMonths.includes(calendarAt(s.game.world, s.game.simTime).month));
  const skiSeason = eco.pisteAvailability > 0;
  let text: string;
  let tone: 'warn' | 'ok' = 'ok';
  if (eco.bottleneck === 'lift') {
    text = `Warteschlange an den Liften – ca. ${Math.round(eco.waitMinutes)} Min. Wartezeit.`;
    tone = 'warn';
  } else if (eco.bottleneck === 'parking') {
    text = `Der Parkplatz ist voll – ${formatNumber(eco.lostAtParking)} Gäste/Std fahren wieder weg.`;
    tone = 'warn';
  } else if (!skiSeason && eco.summerVisitors > 0) {
    text = `${OPERATION[season]} · ${formatNumber(eco.summerVisitors)} Sommergäste/Std · Zufriedenheit ${formatPercent(eco.satisfaction)}`;
  } else if (!skiSeason && season !== 'winter') {
    text = `${SEASON_NAMES[season]} – die Pisten sind schneefrei. Sommerangebote bringen Gäste in der Nebensaison.`;
  } else if (skiSeason && eco.liftAvailability < 0.9) {
    text = `Wind und Sturm: ${formatPercent(1 - eco.liftAvailability)} der Liftkapazität stehen aus Sicherheitsgründen still.`;
    tone = 'warn';
  } else if (skiSeason && eco.pisteSafetyClosed >= 0.1) {
    // Only the share closed for safety – pistes without snow are not blamed on the danger level.
    text = `Lawinengefahr: ${formatPercent(eco.pisteSafetyClosed)} der Pisten sind vorsorglich gesperrt.`;
    tone = 'warn';
  } else if (eco.snowQuality < 0.45 || eco.pisteAvailability < 0.6) {
    // Snow cannons only run November–March; outside that the text must not promise them.
    text = machineMonth ? 'Wenig Schnee – Schneekanonen sichern die Pistenqualität.' : 'Wenig Schnee – ein Teil der Pisten ist geschlossen.';
    tone = 'warn';
  } else {
    text = `Betrieb läuft rund · Zufriedenheit ${formatPercent(eco.satisfaction)}`;
  }
  return (
    <div className={`status status--${tone}`} data-testid="resort-status">
      <Icon name={tone === 'warn' ? 'warning' : 'check'} size={16} />
      <span>{text}</span>
      {(!firstUpgradeDone || tone === 'warn') && (
        <button className="status__action" onClick={() => gameController.setPanel('build')}>
          Ausbau
        </button>
      )}
    </div>
  );
}
