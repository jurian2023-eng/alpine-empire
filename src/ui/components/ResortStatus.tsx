import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { formatPercent } from '../../game/format';
import { Icon } from './Icon';

/** Compact status line shown on the resort tab – explains the bottleneck. */
export function ResortStatus() {
  const eco = useAppStore((s) => s.economy);
  const firstUpgradeDone = useAppStore((s) => s.game.tutorial.firstUpgradeDone);
  let text: string;
  let tone: 'warn' | 'ok' = 'ok';
  if (eco.bottleneck === 'lift') {
    text = `Warteschlange am Schlepplift – Nachfrage ${formatPercent(eco.utilization)} der Kapazität.`;
    tone = 'warn';
  } else if (eco.bottleneck === 'parking') {
    text = 'Der Parkplatz ist voll – Gäste fahren wieder weg.';
    tone = 'warn';
  } else if (eco.snowQuality < 0.45) {
    text = 'Wenig Schnee – Schneekanonen sichern die Pistenqualität.';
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
