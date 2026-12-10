import { memo, useMemo } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { UPGRADES, UPGRADE_ORDER } from '../../game/config/upgrades';
import { formatCHF, formatNumber, formatPercent, formatSignedCHF } from '../../game/format';
import type { Economy, GameState, UpgradeId } from '../../game/types';
import { getUpgradeInfo, previewUpgrade, type UpgradeInfo, type UpgradePreview } from '../../game/upgrades';
import { Icon } from '../components/Icon';

interface Metric {
  label: string;
  format: (eco: Economy) => string;
  value: (eco: Economy) => number;
}

/** The headline metric each upgrade improves – shown as "before → after". */
const PRIMARY: Record<UpgradeId, Metric> = {
  lift_capacity: { label: 'Förderleistung', value: (e) => e.liftCapacity, format: (e) => `${formatNumber(e.liftCapacity)} P./Std` },
  piste_grooming: { label: 'Zufriedenheit', value: (e) => e.satisfaction, format: (e) => formatPercent(e.satisfaction) },
  snowmaking: { label: 'Schneehöhe (Ziel)', value: (e) => e.snowTarget, format: (e) => `${Math.round(e.snowTarget)} cm` },
  ticket_office: { label: 'Ticketpreis', value: (e) => e.ticketPrice, format: (e) => formatCHF(e.ticketPrice) },
  kiosk: { label: 'Umsatz pro Gast', value: (e) => e.revenuePerVisitor, format: (e) => formatCHF(e.revenuePerVisitor) },
  marketing: { label: 'Nachfrage', value: (e) => e.demand, format: (e) => `${formatNumber(e.demand)} /Std` },
  parking: { label: 'Parkplatz-Kapazität', value: (e) => e.parkingCapacity, format: (e) => `${formatNumber(e.parkingCapacity)} /Std` },
};

interface CardModel {
  id: UpgradeId;
  info: UpgradeInfo;
  preview: UpgradePreview | null;
  gainPerHour: number;
}

function buildModels(game: GameState): CardModel[] {
  return UPGRADE_ORDER.map((id) => {
    const info = getUpgradeInfo(game, id);
    const preview = info.status === 'max_level' ? null : previewUpgrade(game, id);
    const gainPerHour = preview ? preview.steadyAfter.netPerHour - preview.steadyBefore.netPerHour : 0;
    return { id, info, preview, gainPerHour };
  });
}

export function BuildPanel() {
  const game = useAppStore((s) => s.game);
  const bottleneck = useAppStore((s) => s.economy.bottleneck);
  // previews depend on levels/reputation/snow – recompute at most a few times per second
  const models = useMemo(() => buildModels(game), [game]);

  const best = useMemo(() => {
    let bestId: UpgradeId | null = null;
    let bestScore = 0;
    for (const m of models) {
      if (m.info.status === 'locked' || m.info.status === 'max_level' || !m.info.cost) continue;
      const score = m.gainPerHour / m.info.cost;
      if (score > bestScore) {
        bestScore = score;
        bestId = m.id;
      }
    }
    return bestId;
  }, [models]);

  return (
    <div className="panel-body" data-testid="build-panel">
      <p className="panel-intro">
        Investiere deine Gewinne. Jede Karte zeigt, was sich verändert – und wie viel Gewinn pro Stunde du langfristig erwarten kannst.
      </p>
      <div className="cards">
        {models.map((m) => (
          <UpgradeCard
            key={m.id}
            model={m}
            money={game.money}
            badge={
              (m.id === 'lift_capacity' && bottleneck === 'lift') || (m.id === 'parking' && bottleneck === 'parking')
                ? 'Engpass'
                : m.id === best
                  ? 'Bester Ertrag'
                  : null
            }
            tutorial={!game.tutorial.firstUpgradeDone && m.id === 'lift_capacity'}
          />
        ))}
      </div>
    </div>
  );
}

const UpgradeCard = memo(function UpgradeCard({ model, money, badge, tutorial }: { model: CardModel; money: number; badge: string | null; tutorial: boolean }) {
  const def = UPGRADES[model.id];
  const { info, preview } = model;
  const primary = PRIMARY[model.id];
  const locked = info.status === 'locked';
  const maxed = info.status === 'max_level';
  const affordable = info.status === 'available';
  const progress = info.cost ? Math.max(0, Math.min(1, money / info.cost)) : 1;
  const req = def.requires;

  return (
    <article
      className={`card ${locked ? 'is-locked' : ''} ${maxed ? 'is-maxed' : ''} ${affordable ? 'is-affordable' : ''} ${tutorial ? 'has-tutorial' : ''}`}
      data-testid={`upgrade-${model.id}`}
      data-status={info.status}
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
          <span className="card__level-num" data-testid={`level-${model.id}`}>{info.level}</span>
          <span className="card__level-max">/{info.maxLevel}</span>
        </div>
      </div>
      {badge && !locked && !maxed ? <span className={`card__badge ${badge === 'Engpass' ? 'is-warn' : ''}`}>{badge}</span> : null}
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

      {!locked && preview ? (
        <dl className="card__effects">
          <div>
            <dt>{primary.label}</dt>
            <dd>
              {primary.format(preview.before)} <span className="arrow">→</span> <strong>{primary.format(preview.after)}</strong>
            </dd>
          </div>
          {Math.round(preview.steadyAfter.visitorsPerHour) !== Math.round(preview.steadyBefore.visitorsPerHour) ? (
            <div>
              <dt>Besucher / Std</dt>
              <dd>
                {formatNumber(preview.steadyBefore.visitorsPerHour)} <span className="arrow">→</span>{' '}
                <strong>{formatNumber(preview.steadyAfter.visitorsPerHour)}</strong>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Betriebskosten</dt>
            <dd className="is-cost">{formatSignedCHF(preview.after.costsPerHour - preview.before.costsPerHour)} /Std</dd>
          </div>
          <div className="card__gain">
            <dt>Gewinn langfristig</dt>
            <dd className={model.gainPerHour >= 0 ? 'is-good' : 'is-bad'}>{formatSignedCHF(model.gainPerHour)} /Std</dd>
          </div>
        </dl>
      ) : null}
      {!locked && preview && model.gainPerHour < 0 ? (
        <p className="card__hint">Bringt erst Gewinn, wenn mehr Kapazität vorhanden ist – sonst wachsen die Warteschlangen.</p>
      ) : null}

      {maxed ? (
        <p className="card__maxed">
          <Icon name="check" size={16} /> Maximal ausgebaut
        </p>
      ) : (
        <button
          className={`btn btn--buy ${affordable ? 'btn--gold' : ''}`}
          disabled={!affordable}
          onClick={() => gameController.buyUpgrade(model.id)}
          data-testid={`buy-${model.id}`}
          style={{ ['--progress' as string]: `${Math.round(progress * 100)}%` }}
        >
          <span className="btn__fill" aria-hidden="true" />
          <span className="btn__label">
            {locked ? (
              <>Gesperrt · {formatCHF(info.cost ?? 0)}</>
            ) : affordable ? (
              <>
                <Icon name="up" size={16} /> Ausbauen · {formatCHF(info.cost ?? 0)}
              </>
            ) : (
              <>Fehlen {formatCHF(info.missingMoney)} · {formatCHF(info.cost ?? 0)}</>
            )}
          </span>
        </button>
      )}
      <details className="card__details">
        <summary>Details</summary>
        <p>{def.description}</p>
      </details>
    </article>
  );
});
