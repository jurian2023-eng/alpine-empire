import { useMemo } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { forecastUpgrade, recommendUpgrade, UPGRADE_ROLE, type UpgradeForecast } from '../../game/analysis';
import { UPGRADES, UPGRADE_ORDER } from '../../game/config/upgrades';
import type { Bottleneck, GameState, UpgradeId } from '../../game/types';
import { Icon } from '../components/Icon';
import { UpgradeCard } from '../components/UpgradeCard';
import { BOTTLENECK_LABEL, bottleneckAdvice, bottleneckSentence } from '../explain';

/** Ausbau: improvements of what exists, effective immediately. */
export const INSTANT_UPGRADES: UpgradeId[] = UPGRADE_ORDER.filter((id) => UPGRADES[id].kind === 'upgrade');

function buildForecasts(game: GameState): UpgradeForecast[] {
  return INSTANT_UPGRADES.map((id) => forecastUpgrade(game, id));
}

/** Short badge text of a card (recommendation, bottleneck, later). */
export function badgeFor(f: UpgradeForecast, recommended: UpgradeId | null, bottleneck: Bottleneck): string | null {
  if (f.reason === 'max_level') return null;
  if (f.reason !== 'pays_off') return 'Lohnt sich später';
  if (f.id === recommended) return 'Empfohlen';
  return addresses(f.id, bottleneck) ? 'Hilft beim Engpass' : null;
}

/** Does buying `id` address the current bottleneck? */
function addresses(id: UpgradeId, bottleneck: Bottleneck): boolean {
  const role = UPGRADE_ROLE[id];
  if (bottleneck === 'lift') return role === 'lift' || id === 'chairlift';
  if (bottleneck === 'parking') return role === 'parking';
  return role === 'demand' || id === 'blue_piste';
}

export function BuildPanel() {
  const game = useAppStore((s) => s.game);
  const eco = useAppStore((s) => s.economy);
  // forecasts use the cached long-term economy – cheap to recompute per render
  const forecasts = useMemo(() => buildForecasts(game), [game]);
  const recommended = useMemo(() => recommendUpgrade(game), [game]);

  return (
    <div className="panel-body" data-testid="build-panel">
      <p className="panel-intro">
        Verbesserungen an bestehenden Anlagen wirken sofort. Jede Karte zeigt Preis, Wirkung, Zusatzkosten und wann sich der Ausbau bezahlt macht – langfristig
        gerechnet. Neue Anlagen und Fahrzeuge findest du unter <strong>Bauen</strong>.
      </p>
      <section className={`bneck bneck--${eco.bottleneck}`} data-testid="bottleneck-box" data-bottleneck={eco.bottleneck}>
        <div className="bneck__title">
          <Icon name={eco.bottleneck === 'demand' ? 'users' : 'warning'} size={16} />
          <span>
            Engpass: <strong>{BOTTLENECK_LABEL[eco.bottleneck]}</strong>
          </span>
        </div>
        <p>{bottleneckSentence(eco)}</p>
        <p className="bneck__advice">{bottleneckAdvice(eco)}</p>
      </section>
      <div className="cards">
        {forecasts.map((f) => (
          <UpgradeCard
            key={f.id}
            forecast={f}
            money={game.money}
            badge={badgeFor(f, recommended, eco.bottleneck)}
            tutorial={!game.tutorial.firstUpgradeDone && f.id === 'lift_capacity'}
          />
        ))}
      </div>
      {recommended && UPGRADES[recommended].kind !== 'upgrade' ? (
        <button className="btn btn--ghost btn--wide" onClick={() => gameController.setPanel('construct')} data-testid="build-to-construct">
          <Icon name="build" size={16} /> Empfehlung: {UPGRADES[recommended].name} unter «Bauen»
        </button>
      ) : null}
    </div>
  );
}
