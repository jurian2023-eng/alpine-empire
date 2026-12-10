import { memo, useMemo } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { forecastUpgrade, recommendUpgrade, UPGRADE_ROLE, type UpgradeForecast } from '../../game/analysis';
import { UPGRADES, UPGRADE_ORDER } from '../../game/config/upgrades';
import { formatCHF, formatNumber, formatSignedCHF } from '../../game/format';
import type { Bottleneck, GameState, UpgradeId } from '../../game/types';
import { Icon } from '../components/Icon';
import { BOTTLENECK_LABEL, bottleneckAdvice, bottleneckSentence, enablerSentence, forecastExplanation, paybackText } from '../explain';
import { FACILITY_OF, PRIMARY } from '../metrics';

function buildForecasts(game: GameState): UpgradeForecast[] {
  return UPGRADE_ORDER.map((id) => forecastUpgrade(game, id));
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
        Jede Karte zeigt Preis, Wirkung, Zusatzkosten und wann sich der Ausbau bezahlt macht – langfristig gerechnet.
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
            badge={
              f.reason !== 'pays_off'
                ? f.reason === 'max_level'
                  ? null
                  : 'Lohnt sich später'
                : f.id === recommended
                  ? 'Empfohlen'
                  : addresses(f.id, eco.bottleneck)
                    ? 'Hilft beim Engpass'
                    : null
            }
            tutorial={!game.tutorial.firstUpgradeDone && f.id === 'lift_capacity'}
          />
        ))}
      </div>
    </div>
  );
}

const UpgradeCard = memo(function UpgradeCard({
  forecast: f,
  money,
  badge,
  tutorial,
}: {
  forecast: UpgradeForecast;
  money: number;
  badge: string | null;
  tutorial: boolean;
}) {
  const def = UPGRADES[f.id];
  const { info } = f;
  const primary = PRIMARY[f.id];
  const locked = info.status === 'locked';
  const maxed = info.status === 'max_level';
  const affordable = info.status === 'available';
  const progress = info.cost ? Math.max(0, Math.min(1, money / info.cost)) : 1;
  const req = def.requires;
  const isNew = def.kind === 'facility' && info.level === 0;
  const facility = FACILITY_OF[f.id];
  const explanation = forecastExplanation(f);
  const enabler = enablerSentence(f);
  const gain = f.deltaNet;
  const badgeTone = badge === 'Lohnt sich später' ? 'is-info' : badge === 'Hilft beim Engpass' ? 'is-warn' : '';
  const visitorsChanged = Math.round(f.after.visitorsPerHour) !== Math.round(f.before.visitorsPerHour);

  return (
    <article
      className={`card ${locked ? 'is-locked' : ''} ${maxed ? 'is-maxed' : ''} ${affordable ? 'is-affordable' : ''} ${tutorial ? 'has-tutorial' : ''}`}
      data-testid={`upgrade-${f.id}`}
      data-status={info.status}
      data-reason={f.reason}
    >
      <div className="card__head">
        <div className="card__icon">
          <Icon name={locked ? 'lock' : def.icon} size={24} />
        </div>
        <div className="card__title">
          <h3>{def.name}</h3>
          <span className="card__tagline">{def.tagline}</span>
        </div>
        <div className="card__level" aria-label={`Stufe ${info.level} von ${info.maxLevel}`}>
          <span className="card__level-num" data-testid={`level-${f.id}`}>{info.level}</span>
          <span className="card__level-max">/{info.maxLevel}</span>
        </div>
      </div>
      {badge && !locked && !maxed ? <span className={`card__badge ${badgeTone}`} data-testid={`badge-${f.id}`}>{badge}</span> : null}
      <div className="card__pips" aria-hidden="true">
        {Array.from({ length: info.maxLevel }, (_, i) => (
          <span key={i} className={i < info.level ? 'is-on' : ''} />
        ))}
      </div>

      {locked && req ? (
        <p className="card__locked">
          <Icon name="lock" size={14} /> Freischaltung: {UPGRADES[req.id].name} Stufe {req.level}
        </p>
      ) : null}

      {!locked && !maxed ? (
        <dl className="card__effects">
          <div>
            <dt>{primary.label}</dt>
            <dd>
              {primary.format(f.before)} <span className="arrow">→</span> <strong>{primary.format(f.after)}</strong>
            </dd>
          </div>
          <div>
            <dt>Beförderte Gäste</dt>
            <dd>
              {visitorsChanged ? (
                <>
                  {formatNumber(f.before.visitorsPerHour)} <span className="arrow">→</span> <strong>{formatNumber(f.after.visitorsPerHour)}</strong> /Std
                </>
              ) : (
                <span className="is-muted">unverändert ({formatNumber(f.before.visitorsPerHour)} /Std)</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Mehreinnahmen</dt>
            <dd className={f.deltaRevenue >= 0.5 ? 'is-good' : ''}>{formatSignedCHF(f.deltaRevenue)} /Std</dd>
          </div>
          <div>
            <dt>Zusätzliche Kosten</dt>
            <dd className={f.deltaCosts >= 0.5 ? 'is-cost' : ''}>{formatSignedCHF(f.deltaCosts)} /Std</dd>
          </div>
          <div className="card__gain">
            <dt>Gewinn</dt>
            <dd className={gain >= 0.5 ? 'is-good' : gain <= -0.5 ? 'is-bad' : ''} data-testid={`gain-${f.id}`}>
              {formatSignedCHF(gain)} /Std
            </dd>
          </div>
          <div>
            <dt>Amortisation</dt>
            <dd data-testid={`payback-${f.id}`}>{paybackText(f.paybackHours)}</dd>
          </div>
        </dl>
      ) : null}
      {!locked && !maxed && (explanation || enabler) ? (
        <div className="card__why" data-testid={`why-${f.id}`}>
          <Icon name="info" size={14} />
          <p>
            {explanation} {enabler ? <strong>{enabler}</strong> : null}
          </p>
        </div>
      ) : null}

      {maxed ? (
        <p className="card__maxed">
          <Icon name="check" size={16} /> Maximal ausgebaut
        </p>
      ) : (
        <button
          className={`btn btn--buy ${affordable ? 'btn--gold' : ''}`}
          disabled={!affordable}
          onClick={() => gameController.buyUpgrade(f.id)}
          data-testid={`buy-${f.id}`}
          style={{ ['--progress' as string]: `${Math.round(progress * 100)}%` }}
        >
          <span className="btn__fill" aria-hidden="true" />
          <span className="btn__label">
            {locked ? (
              <>Gesperrt · {formatCHF(info.cost ?? 0)}</>
            ) : affordable ? (
              <>
                <Icon name={isNew ? 'build' : 'up'} size={16} /> {isNew ? 'Bauen' : 'Ausbauen'} · {formatCHF(info.cost ?? 0)}
              </>
            ) : (
              <>
                Fehlen {formatCHF(info.missingMoney)} · {formatCHF(info.cost ?? 0)}
              </>
            )}
          </span>
        </button>
      )}
      <details className="card__details">
        <summary>Details</summary>
        <p>{def.description}</p>
        {facility ? (
          <button className="link-btn" onClick={() => gameController.showFacility(facility)} data-testid={`show-${f.id}`}>
            <Icon name="camera" size={14} /> In der Welt zeigen
          </button>
        ) : null}
      </details>
    </article>
  );
});
