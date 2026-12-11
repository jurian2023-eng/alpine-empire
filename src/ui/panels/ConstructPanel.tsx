import { useMemo } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore, type ConstructGroup, type ConstructTab, type GameEvent } from '../../app/store';
import { forecastUpgrade, recommendUpgrade } from '../../game/analysis';
import { MILESTONES } from '../../game/config/milestones';
import { UPGRADES, UPGRADE_ORDER } from '../../game/config/upgrades';
import { crewCount, projectViews, type ProjectView } from '../../game/construction';
import { formatCHF, formatNumber, formatPercent } from '../../game/format';
import { milestoneViews } from '../../game/milestones';
import type { UpgradeId } from '../../game/types';
import { siteStatus, type SiteStatus } from '../../game/upgrades';
import { Icon } from '../components/Icon';
import { ProjectProgress, projectKindText, UpgradeCard } from '../components/UpgradeCard';
import { FACILITY_OF } from '../metrics';
import { badgeFor } from './BuildPanel';

/** A completion counts as "Fertiggestellt" (fresh) for this long (real time). */
const FRESH_MS = 10 * 60 * 1000;

const TABS: { id: ConstructTab; label: string }[] = [
  { id: 'sites', label: 'Bauplätze' },
  { id: 'projects', label: 'Projekte' },
  { id: 'fleet', label: 'Fuhrpark' },
  { id: 'goals', label: 'Ziele' },
];

const GROUPS: { id: ConstructGroup; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'lift', label: 'Lifte' },
  { id: 'piste', label: 'Pisten' },
  { id: 'gastronomy', label: 'Gastronomie' },
  { id: 'lodging', label: 'Unterkunft' },
  { id: 'service', label: 'Service' },
  { id: 'technical', label: 'Technik' },
  { id: 'summer', label: 'Sommer' },
  { id: 'safety', label: 'Sicherheit' },
];

const FACILITIES: UpgradeId[] = UPGRADE_ORDER.filter((id) => UPGRADES[id].kind === 'facility');
const VEHICLES: UpgradeId[] = UPGRADE_ORDER.filter((id) => UPGRADES[id].kind === 'vehicle');

/** Locked and fully built sites go to the end; the rest keeps the data order (no jumping cards). */
const SITE_RANK: Record<SiteStatus, number> = { available: 0, operating: 0, building: 0, planned: 0, locked: 1, complete: 2 };

function freshIds(events: GameEvent[], now: number): Set<string> {
  return new Set(events.filter((e) => e.kind === 'completed' && now - e.at < FRESH_MS).map((e) => e.id));
}

export function ConstructPanel() {
  const tab = useAppStore((s) => s.constructTab);
  const projects = useAppStore((s) => s.game.construction.projects.length);
  return (
    <div className="panel-body" data-testid="construct-panel">
      <div className="seg seg--4" role="tablist" aria-label="Bauen">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`seg__btn ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => useAppStore.setState({ constructTab: t.id })}
            data-testid={`construct-tab-${t.id}`}
          >
            {t.label}
            {t.id === 'projects' && projects > 0 ? <span className="seg__count">{projects}</span> : null}
          </button>
        ))}
      </div>
      {tab === 'sites' ? <Sites /> : tab === 'projects' ? <Projects /> : tab === 'fleet' ? <Fleet /> : <Goals />}
    </div>
  );
}

// ------------------------------------------------------------------ sites

function CrewLine({ views, link = true }: { views: ProjectView[]; link?: boolean }) {
  const game = useAppStore((s) => s.game);
  const crews = crewCount(game);
  const busy = views.filter((v) => v.status === 'building' && UPGRADES[v.project.id].kind !== 'vehicle').length;
  const waiting = views.filter((v) => v.status === 'planned').length;
  return (
    <button className="crew" onClick={() => useAppStore.setState({ constructTab: 'projects' })} disabled={!link} data-testid="crew-line">
      <Icon name="users" size={16} />
      <span>
        Bautrupps: <strong>{crews - busy} von {crews} frei</strong>
        {waiting > 0 ? <> · {waiting} geplant</> : null}
      </span>
      {link && views.length > 0 ? <span className="crew__more">Projekte ansehen</span> : null}
    </button>
  );
}

function Sites() {
  const game = useAppStore((s) => s.game);
  const eco = useAppStore((s) => s.economy);
  const events = useAppStore((s) => s.events);
  const group = useAppStore((s) => s.constructGroup);
  const views = useMemo(() => projectViews(game), [game]);
  const ids = useMemo(() => {
    const list = FACILITIES.filter((id) => group === 'all' || UPGRADES[id].group === group);
    return list
      .map((id, i) => ({ id, i, rank: SITE_RANK[siteStatus(game, id)] }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((x) => x.id);
  }, [game, group]);
  // forecasts only for the cards that are shown
  const forecasts = useMemo(() => ids.map((id) => forecastUpgrade(game, id)), [game, ids]);
  const recommended = useMemo(() => recommendUpgrade(game), [game]);
  const fresh = freshIds(events, Date.now());

  return (
    <>
      <p className="panel-intro">
        Neue Anlagen werden auf ihrem Bauplatz errichtet. Der Preis wird bei Auftrag bezahlt; Einnahmen und Kosten beginnen mit der Fertigstellung. Bauen geht
        auch weiter, wenn das Spiel geschlossen ist.
      </p>
      <CrewLine views={views} />
      <div className="chips" role="tablist" aria-label="Kategorie">
        {GROUPS.map((g) => (
          <button
            key={g.id}
            role="tab"
            aria-selected={group === g.id}
            className={`chip ${group === g.id ? 'is-active' : ''}`}
            onClick={() => useAppStore.setState({ constructGroup: g.id })}
            data-testid={`group-${g.id}`}
          >
            {g.label}
          </button>
        ))}
      </div>
      <div className="cards">
        {forecasts.map((f) => {
          const status = siteStatus(game, f.id);
          return (
            <UpgradeCard
              key={f.id}
              forecast={f}
              money={game.money}
              badge={badgeFor(f, recommended, eco.bottleneck)}
              tutorial={false}
              view={views.find((v) => v.project.id === f.id) ?? null}
              site={fresh.has(f.id) && (status === 'operating' || status === 'complete') ? 'fresh' : status}
            />
          );
        })}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ projects

function Projects() {
  const game = useAppStore((s) => s.game);
  const events = useAppStore((s) => s.events);
  const views = useMemo(() => projectViews(game), [game]);
  const completed = events.filter((e) => e.kind === 'completed');
  return (
    <>
      <CrewLine views={views} link={false} />
      {views.length === 0 ? (
        <div className="empty" data-testid="projects-empty">
          <Icon name="build" size={22} />
          <p>Zurzeit wird nichts gebaut. Wähle unter «Bauplätze» eine neue Anlage oder bestelle im Fuhrpark ein Fahrzeug.</p>
          <button className="btn btn--ghost" onClick={() => useAppStore.setState({ constructTab: 'sites' })}>
            Zu den Bauplätzen
          </button>
        </div>
      ) : (
        <div className="cards cards--list">
          {views.map((v) => {
            const def = UPGRADES[v.project.id];
            const facility = FACILITY_OF[v.project.id];
            return (
              <article key={v.project.id} className="card card--project" data-testid={`proj-${v.project.id}`} data-status={v.status}>
                <div className="card__head">
                  <div className="card__icon">
                    <Icon name={def.icon} size={22} />
                  </div>
                  <div className="card__title">
                    <h3>{def.name}</h3>
                    <span className="card__tagline">
                      {projectKindText(v.project.id, v.project.toLevel)} · bezahlt {formatCHF(v.project.cost)}
                    </span>
                  </div>
                </div>
                <ProjectProgress view={v} />
                {facility ? (
                  <button className="link-btn" onClick={() => gameController.showFacility(facility)} data-testid={`proj-show-${v.project.id}`}>
                    <Icon name="camera" size={14} /> Baustelle zeigen
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
      <p className="panel-note">
        <Icon name="info" size={14} /> Jeder Bautrupp arbeitet an einem Projekt; weitere Aufträge warten in der Reihenfolge ihrer Bestellung. Fahrzeuge werden
        parallel geliefert. Ab Stufe 2 der Werkstatt steht ein zusätzlicher Bautrupp bereit.
      </p>
      {completed.length > 0 ? (
        <section className="done-list" data-testid="completed-list">
          <h3>Zuletzt fertiggestellt</h3>
          <ul>
            {completed.map((e, i) => (
              <li key={`${e.id}-${e.level}-${i}`}>
                <Icon name="check" size={14} />
                <span>
                  {UPGRADES[e.id as UpgradeId]?.name ?? e.id} – {projectKindText(e.id as UpgradeId, e.level)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------ fleet

function Fleet() {
  const game = useAppStore((s) => s.game);
  const eco = useAppStore((s) => s.economy);
  const views = useMemo(() => projectViews(game), [game]);
  const ids: UpgradeId[] = useMemo(() => [...VEHICLES, 'vehicle_hall', 'workshop'], []);
  const forecasts = useMemo(() => ids.map((id) => forecastUpgrade(game, id)), [game, ids]);
  const recommended = useMemo(() => recommendUpgrade(game), [game]);
  const ordered = views.filter((v) => UPGRADES[v.project.id].kind === 'vehicle').length;
  return (
    <>
      <dl className="fleet-sum" data-testid="fleet-summary">
        <div>
          <dt>Fahrzeuge</dt>
          <dd data-testid="fleet-vehicles">
            {formatNumber(eco.fleet.vehicles)} <span>von {formatNumber(eco.fleet.slots)} Plätzen</span>
          </dd>
        </div>
        <div>
          <dt>Präparation</dt>
          <dd className={eco.grooming.coverage >= 0.99 ? 'is-good' : 'is-warn'} data-testid="fleet-coverage">
            {formatPercent(eco.grooming.coverage)}
          </dd>
        </div>
        <div>
          <dt>Unterwegs</dt>
          <dd>{ordered > 0 ? `${ordered} Lieferung${ordered > 1 ? 'en' : ''}` : 'keine'}</dd>
        </div>
      </dl>
      <p className="panel-intro">
        {eco.grooming.coverage < 0.99
          ? `Die Pistenfahrzeuge schaffen nachts nur ${formatPercent(eco.grooming.coverage)} der offenen Pisten – das kostet Zufriedenheit. Zusätzliche Raupen helfen.`
          : 'Alle offenen Pisten werden jede Nacht präpariert.'}{' '}
        Jedes Fahrzeug braucht einen Platz in der Fahrzeughalle. Die Grundausstattung (Schneeraupe, Pistenpräparation) wird unter «Ausbau» verbessert.
      </p>
      <div className="cards">
        {forecasts.map((f) => (
          <UpgradeCard
            key={f.id}
            forecast={f}
            money={game.money}
            badge={badgeFor(f, recommended, eco.bottleneck)}
            tutorial={false}
            view={views.find((v) => v.project.id === f.id) ?? null}
            site={UPGRADES[f.id].kind === 'facility' ? siteStatus(game, f.id) : undefined}
          />
        ))}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ goals

function Goals() {
  const game = useAppStore((s) => s.game);
  const views = useMemo(() => milestoneViews(game), [game]);
  const reached = views.filter((v) => v.reached).length;
  return (
    <>
      <p className="panel-intro">
        Meilensteine zeigen, wie sich die Arvenalp entwickelt. Sie werden automatisch erreicht – <strong data-testid="goals-count">{reached}</strong> von{' '}
        {MILESTONES.length}.
      </p>
      <ol className="goals">
        {views.map((v) => (
          <li key={v.def.id} className={`goal ${v.reached ? 'is-reached' : ''}`} data-testid={`goal-${v.def.id}`} data-reached={v.reached}>
            <div className="goal__icon">
              <Icon name={v.reached ? 'check' : 'star'} size={16} />
            </div>
            <div className="goal__body">
              <div className="goal__head">
                <h3>{v.def.name}</h3>
                <span>{v.reached ? 'Erreicht' : `${Math.floor(v.progress * 100)} %`}</span>
              </div>
              <p>{v.def.description}</p>
              {!v.reached ? (
                <div className="goal__bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(2, v.progress * 100)}%` }} />
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
