import { memo } from 'react';
import { gameController } from '../../app/gameController';
import type { UpgradeForecast } from '../../game/analysis';
import { BALANCE } from '../../game/config/balance';
import { UPGRADES } from '../../game/config/upgrades';
import type { ProjectView } from '../../game/construction';
import { formatCHF, formatDuration, formatNumber, formatPercent, formatSignedCHF } from '../../game/format';
import type { SiteStatus } from '../../game/upgrades';
import { enablerSentence, forecastExplanation, paybackText, requirementText } from '../explain';
import { FACILITY_OF, PRIMARY } from '../metrics';
import { Icon } from './Icon';

/** Status label of a build site; 'fresh' = completed a few minutes ago. */
export const SITE_STATUS_LABEL: Record<SiteStatus | 'fresh', string> = {
  locked: 'Gesperrt',
  available: 'Verfügbar',
  planned: 'Geplant',
  building: 'Im Bau',
  operating: 'In Betrieb',
  complete: 'Vollständig ausgebaut',
  fresh: 'Fertiggestellt',
};

/** "Neubau", "Ausbau auf Stufe 3" or "Lieferung" for a project. */
export function projectKindText(id: keyof typeof UPGRADES, toLevel: number): string {
  const def = UPGRADES[id];
  if (def.kind === 'vehicle') return toLevel > 1 ? `Lieferung (Fahrzeug ${toLevel})` : 'Lieferung';
  return toLevel > 1 ? `Ausbau auf Stufe ${toLevel}` : 'Neubau';
}

/** Progress bar and time left of a running or planned project. */
export function ProjectProgress({ view, testId }: { view: ProjectView; testId?: string }) {
  const vehicle = UPGRADES[view.project.id].kind === 'vehicle';
  const pct = Math.floor(view.progress * 100);
  const planned = view.status === 'planned';
  return (
    <div className={`proj ${planned ? 'is-planned' : ''}`} data-testid={testId} data-status={view.status}>
      <div className="proj__row">
        <span className="proj__state">
          <Icon name={planned ? 'clock' : vehicle ? 'groomer' : 'build'} size={14} />
          {planned ? 'Geplant – wartet auf einen Bautrupp' : vehicle ? 'Lieferung unterwegs' : view.project.toLevel > 1 ? 'Ausbau läuft' : 'Im Bau'}
        </span>
        <span className="proj__pct">{pct} %</span>
      </div>
      <div className="proj__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Baufortschritt">
        <span style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
      <div className="proj__time">
        {planned ? 'Fertig in ca. ' : 'Noch '}
        <strong>{formatDuration(Math.ceil(view.remaining))}</strong>
      </div>
    </div>
  );
}

export const UpgradeCard = memo(function UpgradeCard({
  forecast: f,
  money,
  badge,
  tutorial,
  view,
  site,
}: {
  forecast: UpgradeForecast;
  money: number;
  badge: string | null;
  tutorial: boolean;
  /** The running or planned project of this card, if any. */
  view?: ProjectView | null;
  /** Build-site status (facilities in the build menu). */
  site?: SiteStatus | 'fresh';
}) {
  const def = UPGRADES[f.id];
  const { info } = f;
  const primary = PRIMARY[f.id];
  const locked = info.status === 'locked';
  const maxed = info.status === 'max_level';
  const building = info.status === 'in_construction';
  const affordable = info.status === 'available';
  const progress = info.cost ? Math.max(0, Math.min(1, money / info.cost)) : 1;
  const vehicle = def.kind === 'vehicle';
  const isNew = def.kind === 'facility' && info.level === 0;
  const facility = FACILITY_OF[f.id];
  const explanation = forecastExplanation(f);
  const enabler = enablerSentence(f);
  const gain = f.deltaNet;
  const badgeTone = badge === 'Lohnt sich später' ? 'is-info' : badge === 'Hilft beim Engpass' ? 'is-warn' : '';
  const visitorsChanged = Math.round(f.after.visitorsPerHour) !== Math.round(f.before.visitorsPerHour);
  const verb = vehicle ? 'Bestellen' : isNew ? 'Bauen' : 'Ausbauen';
  const timeLabel = vehicle ? 'Lieferzeit' : 'Bauzeit';
  const showEffects = !locked && !maxed;

  return (
    <article
      className={`card ${locked ? 'is-locked' : ''} ${maxed ? 'is-maxed' : ''} ${affordable ? 'is-affordable' : ''} ${building ? 'is-building' : ''} ${tutorial ? 'has-tutorial' : ''}`}
      data-testid={`upgrade-${f.id}`}
      data-status={info.status}
      data-reason={f.reason}
      data-site={site}
    >
      <div className="card__head">
        <div className="card__icon">
          <Icon name={locked ? 'lock' : def.icon} size={24} />
        </div>
        <div className="card__title">
          <h3>{def.name}</h3>
          <span className="card__tagline">{def.tagline}</span>
        </div>
        <div className="card__level" aria-label={vehicle ? `${info.level} von ${info.maxLevel} Fahrzeugen` : `Stufe ${info.level} von ${info.maxLevel}`}>
          <span className="card__level-num" data-testid={`level-${f.id}`}>{info.level}</span>
          <span className="card__level-max">/{info.maxLevel}</span>
        </div>
      </div>
      {site ? (
        <span className={`site-chip site-chip--${site}`} data-testid={`site-${f.id}`}>
          {SITE_STATUS_LABEL[site]}
        </span>
      ) : null}
      {badge && !locked && !maxed && !building ? <span className={`card__badge ${badgeTone}`} data-testid={`badge-${f.id}`}>{badge}</span> : null}
      <div className="card__pips" aria-hidden="true">
        {Array.from({ length: info.maxLevel }, (_, i) => (
          <span key={i} className={i < info.level ? 'is-on' : building && i === info.level ? 'is-next' : ''} />
        ))}
      </div>

      {locked ? (
        <p className="card__locked">
          <Icon name="lock" size={14} /> Freischaltung: {requirementText(info)}
        </p>
      ) : null}

      {showEffects ? (
        <dl className="card__effects">
          <div>
            <dt>{building ? `${primary.label} danach` : primary.label}</dt>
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
          {info.buildSeconds > 0 && !building ? (
            <div>
              <dt>{timeLabel}</dt>
              <dd data-testid={`time-${f.id}`}>{formatDuration(info.buildSeconds)}</dd>
            </div>
          ) : null}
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
      {showEffects && !building && (explanation || enabler) ? (
        <div className="card__why" data-testid={`why-${f.id}`}>
          <Icon name="info" size={14} />
          <p>
            {explanation} {enabler ? <strong>{enabler}</strong> : null}
          </p>
        </div>
      ) : null}

      {maxed ? (
        <p className="card__maxed">
          <Icon name="check" size={16} /> {vehicle ? 'Fuhrpark komplett' : 'Maximal ausgebaut'}
        </p>
      ) : building && view ? (
        <ProjectProgress view={view} testId={`project-${f.id}`} />
      ) : (
        <>
          {info.status === 'no_slot' ? (
            <p className="card__hint" data-testid={`hint-${f.id}`}>
              <Icon name="warning" size={14} /> Alle Fahrzeugplätze belegt – zuerst die Fahrzeughalle bauen oder ausbauen.
            </p>
          ) : info.status === 'queue_full' ? (
            <p className="card__hint" data-testid={`hint-${f.id}`}>
              <Icon name="warning" size={14} /> Bauliste voll ({BALANCE.construction.maxProjects} Aufträge) – warte, bis ein Projekt fertig ist.
            </p>
          ) : null}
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
              ) : info.status === 'no_slot' ? (
                <>Kein Platz frei · {formatCHF(info.cost ?? 0)}</>
              ) : info.status === 'queue_full' ? (
                <>Bauliste voll · {formatCHF(info.cost ?? 0)}</>
              ) : affordable ? (
                <>
                  <Icon name={isNew || vehicle ? 'build' : 'up'} size={16} /> {verb} · {formatCHF(info.cost ?? 0)}
                </>
              ) : (
                <>
                  Fehlen {formatCHF(info.missingMoney)} · {formatCHF(info.cost ?? 0)}
                </>
              )}
            </span>
          </button>
        </>
      )}
      <details className="card__details">
        <summary>Details</summary>
        <p>{def.description}</p>
        {f.after.satisfaction !== f.before.satisfaction ? (
          <p className="card__fact">
            Zufriedenheit: {formatPercent(f.before.satisfaction)} → {formatPercent(f.after.satisfaction)}
          </p>
        ) : null}
        {facility ? (
          <button className="link-btn" onClick={() => gameController.showFacility(facility)} data-testid={`show-${f.id}`}>
            <Icon name="camera" size={14} /> In der Welt zeigen
          </button>
        ) : null}
      </details>
    </article>
  );
});
