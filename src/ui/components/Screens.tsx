import { useState } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { BALANCE } from '../../game/config/balance';
import { MILESTONES } from '../../game/config/milestones';
import { UPGRADES } from '../../game/config/upgrades';
import { MANAGERS, PROGRAMS, type ManagerId, type ProgramId } from '../../game/config/staff';
import { EVENTS, MONTHS, SEASON_NAMES, WEATHER_KINDS, type WeatherId } from '../../game/config/world';
import type { WorldReport } from '../../game/types';
import { calendarOfDay } from '../../game/world';
import { formatCHF, formatDuration, formatNumber, formatPercent, formatSignedCHF } from '../../game/format';
import { describeLogEntry } from '../../game/managementText';
import { Emblem, Icon } from './Icon';
import { ConfirmDialog, Modal } from './Modal';

export const RESORT_NAME = 'Arvenalp';

export function TitleScreen() {
  const hasSave = useAppStore((s) => s.hasExistingSave);
  const [confirmNew, setConfirmNew] = useState(false);
  return (
    <div className="title-screen" data-testid="title-screen">
      <div className="title-screen__inner">
        <Emblem size={76} />
        <h1 className="title-screen__logo">
          ALPINE <span>EMPIRE</span>
        </h1>
        <p className="title-screen__subtitle">Idle Ski Resort Manager</p>
        <div className="title-screen__actions">
          {hasSave ? (
            <>
              <button className="btn btn--gold btn--large" onClick={() => gameController.continueGame()} data-testid="continue-game" data-autofocus>
                Weiterspielen
              </button>
              <button className="btn btn--ghost" onClick={() => setConfirmNew(true)} data-testid="new-game">
                Neues Skigebiet
              </button>
            </>
          ) : (
            <button className="btn btn--gold btn--large" onClick={() => gameController.continueGame()} data-testid="start-game">
              Skigebiet übernehmen
            </button>
          )}
        </div>
        <p className="title-screen__foot">Keine Werbung · Keine Echtgeldkäufe · Fortschritt auch offline</p>
      </div>
      <span className="title-screen__version">v{__APP_VERSION__}</span>
      {confirmNew ? (
        <ConfirmDialog
          title="Neues Skigebiet gründen?"
          text={<p>Dein bisheriger Fortschritt wird gelöscht. Dies kann nicht rückgängig gemacht werden.</p>}
          confirmLabel="Neu beginnen"
          danger
          onCancel={() => setConfirmNew(false)}
          onConfirm={() => {
            setConfirmNew(false);
            gameController.resetGame();
          }}
        />
      ) : null}
    </div>
  );
}

const INTRO_STEPS = [
  {
    icon: 'mountain',
    title: `Willkommen auf der ${RESORT_NAME}`,
    text: `Die Gemeinde vertraut dir ihr kleines Skigebiet an: eine Anfängerpiste, einen Schlepplift und eine Talstation. Dein Ziel: ein Wintersport-Imperium.`,
  },
  {
    icon: 'coins',
    title: 'Dein Skigebiet arbeitet für dich',
    text: `Gäste reisen automatisch an, kaufen Skipässe und fahren Ski. Einnahmen minus Betriebskosten landen auf deinem Konto – auch wenn das Spiel geschlossen ist (bis ${formatDuration(BALANCE.offline.maxSeconds)}).`,
  },
  {
    icon: 'lift',
    title: 'Dein erster Schritt',
    text: 'Am Schlepplift bildet sich eine Warteschlange – er ist der Engpass. Öffne «Ausbau» und erhöhe seine Förderleistung.',
  },
];

export function IntroDialog() {
  const [step, setStep] = useState(0);
  const s = INTRO_STEPS[step];
  const last = step === INTRO_STEPS.length - 1;
  return (
    <Modal labelledBy="intro-title" className="modal--intro">
      <div className="intro__icon">
        <Icon name={s.icon} size={34} />
      </div>
      <h2 id="intro-title" className="modal__title">{s.title}</h2>
      <p className="modal__text">{s.text}</p>
      <div className="intro__dots" aria-hidden="true">
        {INTRO_STEPS.map((_, i) => (
          <span key={i} className={i === step ? 'is-on' : ''} />
        ))}
      </div>
      <div className="modal__actions">
        {step > 0 ? (
          <button className="btn btn--ghost" onClick={() => setStep(step - 1)}>
            Zurück
          </button>
        ) : (
          <button className="btn btn--ghost" onClick={() => gameController.finishIntro()} data-testid="intro-skip">
            Überspringen
          </button>
        )}
        <button
          className="btn btn--gold"
          data-autofocus
          data-testid="intro-next"
          onClick={() => (last ? gameController.finishIntro() : setStep(step + 1))}
        >
          {last ? 'Los geht’s' : 'Weiter'}
        </button>
      </div>
    </Modal>
  );
}

export function OfflineReportDialog() {
  const report = useAppStore((s) => s.offlineReport);
  if (!report) return null;
  const r = report.report;
  const mg = r.management;
  return (
    <Modal labelledBy="offline-title" className="modal--report" onClose={() => gameController.dismissOfflineReport()}>
      <div className="report" data-testid="offline-report">
        <div className="report__head">
          <Icon name="clock" size={28} />
          <div>
            <h2 id="offline-title" className="modal__title">Willkommen zurück!</h2>
            <p className="report__sub">
              Du warst <strong data-testid="offline-elapsed">{formatDuration(report.elapsedMs / 1000)}</strong> abwesend.
              {report.capped ? <> Angerechnet wurden maximal {formatDuration(report.creditedSeconds).replace(/\.$/, '')}.</> : null}
            </p>
          </div>
        </div>
        <dl className="report__rows">
          <div>
            <dt>Besucher</dt>
            <dd data-testid="offline-visitors">{formatNumber(Math.floor(r.visitors))}</dd>
          </div>
          <div>
            <dt>Bruttoeinnahmen</dt>
            <dd className="is-good">{formatCHF(r.gross)}</dd>
          </div>
          <div>
            <dt>Betriebskosten</dt>
            <dd className="is-bad">−{formatCHF(r.costs)}</dd>
          </div>
          <div className="report__net">
            <dt>{mg.invested > 0 ? 'Betriebsergebnis' : 'Nettogewinn'}</dt>
            <dd data-testid="offline-net">{formatSignedCHF(r.net)}</dd>
          </div>
          {mg.invested > 0 ? (
            <>
              <div>
                <dt>Investitionen Autopilot</dt>
                <dd className="is-bad" data-testid="offline-invested">
                  −{formatCHF(mg.invested)}
                </dd>
              </div>
              <div>
                <dt>Veränderung Guthaben</dt>
                <dd data-testid="offline-balance">{formatSignedCHF(r.net - mg.invested)}</dd>
              </div>
            </>
          ) : null}
        </dl>
        {r.start && r.end ? (
          <dl className="report__rows report__rows--compact" data-testid="offline-changes">
            <Change label="Gäste / Std" from={r.start.visitorsPerHour} to={r.end.visitorsPerHour} format={(v) => formatNumber(v)} />
            <Change label="Ruf" from={r.start.reputation} to={r.end.reputation} format={(v) => formatNumber(v)} />
            <Change label="Zufriedenheit" from={r.start.satisfaction} to={r.end.satisfaction} format={(v) => formatPercent(v)} />
            {r.end.extraStaff !== r.start.extraStaff ? <Change label="Zusatzpersonal" from={r.start.extraStaff} to={r.end.extraStaff} format={(v) => formatNumber(v)} /> : null}
          </dl>
        ) : null}
        {r.world ? <WorldSection world={r.world} /> : null}
        {mg.actionCount > 0 ? (
          <section className="report__list" data-testid="offline-decisions">
            <h3>Entscheidungen des Geschäftsführers ({formatNumber(mg.actionCount)})</h3>
            <ul>
              {mg.actions.slice(-6).reverse().map((a, i) => {
                const d = describeLogEntry(a);
                return (
                  <li key={`${a.t}-${i}`}>
                    <Icon name="check" size={14} />
                    <span>
                      {d.title}
                      <span className="is-muted"> · {d.reason}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            {mg.actionCount > 6 ? (
              <button
                className="btn btn--ghost report__more"
                onClick={() => {
                  gameController.dismissOfflineReport();
                  useAppStore.setState({ managementTab: 'reports' });
                  gameController.setPanel('management');
                }}
                data-testid="offline-all-decisions"
              >
                Alle Entscheidungen ansehen
              </button>
            ) : null}
          </section>
        ) : null}
        {mg.trainings.length > 0 ? (
          <section className="report__list" data-testid="offline-trainings">
            <h3>Weiterbildungen abgeschlossen</h3>
            <ul>
              {mg.trainings.map((t, i) => (
                <li key={`${t.id}-${i}`}>
                  <Icon name="star" size={14} />
                  <span>
                    {t.kind === 'program' ? PROGRAMS[t.id as ProgramId].name : `Führungsseminar ${MANAGERS[t.id as ManagerId].name}`} – Stufe {t.level}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {r.completed.length > 0 ? (
          <section className="report__list" data-testid="offline-completed">
            <h3>Fertiggestellt</h3>
            <ul>
              {r.completed.map((c, i) => (
                <li key={`${c.id}-${c.level}-${i}`}>
                  <Icon name="check" size={14} />
                  <span>
                    {UPGRADES[c.id].name}
                    {UPGRADES[c.id].kind === 'vehicle' ? ' geliefert' : c.level > 1 ? ` – Stufe ${c.level}` : ' – in Betrieb'}
                    <span className="is-muted"> · nach {formatDuration(c.at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {r.milestones.length > 0 ? (
          <section className="report__list" data-testid="offline-milestones">
            <h3>Meilensteine</h3>
            <ul>
              {r.milestones.map((m) => (
                <li key={m}>
                  <Icon name="star" size={14} />
                  <span>{MILESTONES.find((x) => x.id === m)?.name ?? m}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {report.state.construction.projects.length > 0 ? (
          <p className="report__sub" data-testid="offline-running">
            Noch in Arbeit: {report.state.construction.projects.map((p) => UPGRADES[p.id].name).join(', ')}.
          </p>
        ) : null}
        <button className="btn btn--gold btn--large" onClick={() => gameController.dismissOfflineReport()} data-autofocus data-testid="offline-close">
          Einnahmen verbuchen
        </button>
      </div>
    </Modal>
  );
}

export function SuspendedOverlay() {
  return (
    <Modal labelledBy="suspended-title" className="modal--small">
      <h2 id="suspended-title" className="modal__title">In einem anderen Fenster aktiv</h2>
      <p className="modal__text">
        ALPINE EMPIRE wurde in einem anderen Tab oder Fenster geöffnet. Um doppelte Einnahmen und Datenverlust zu vermeiden, ist dieses Fenster pausiert.
      </p>
      <div className="modal__actions">
        <button className="btn btn--gold" onClick={() => window.location.reload()} data-autofocus>
          Hier weiterspielen
        </button>
      </div>
    </Modal>
  );
}

export function ErrorScreen() {
  const error = useAppStore((s) => s.fatalError);
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal labelledBy="error-title" className="modal--small">
      <h2 id="error-title" className="modal__title">Spielstand kann nicht geladen werden</h2>
      <p className="modal__text">{error}</p>
      <p className="modal__text">Bitte lade die neueste Version des Spiels. Dein Spielstand bleibt unverändert gespeichert.</p>
      <div className="modal__actions">
        <button className="btn btn--danger-ghost" onClick={() => setConfirm(true)}>
          Neu beginnen
        </button>
        <button className="btn btn--gold" onClick={() => window.location.reload()} data-autofocus>
          Neu laden
        </button>
      </div>
      {confirm ? (
        <ConfirmDialog
          title="Spielstand überschreiben?"
          text={<p>Der vorhandene Spielstand wird gelöscht.</p>}
          confirmLabel="Löschen und neu beginnen"
          danger
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            useAppStore.setState({ phase: 'title', fatalError: null });
            gameController.resetGame();
          }}
        />
      ) : null}
    </Modal>
  );
}

export function LoadingScreen() {
  return (
    <div className="loading" role="status">
      <Emblem size={64} />
      <span>Skigebiet wird geladen …</span>
    </div>
  );
}

function Change({ label, from, to, format }: { label: string; from: number; to: number; format: (v: number) => string }) {
  const same = format(from) === format(to);
  return (
    <div>
      <dt>{label}</dt>
      <dd className={same ? '' : to > from ? 'is-good' : 'is-bad'}>{same ? format(to) : `${format(from)} → ${format(to)}`}</dd>
    </div>
  );
}

/** Phase 06: weather, seasons, closures and events of the absence. */
function WorldSection({ world }: { world: WorldReport }) {
  const kinds = (Object.entries(world.weather) as [WeatherId, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (kinds.length === 0 && world.events.length === 0) return null;
  const day = (d: number) => {
    const c = calendarOfDay(d);
    return `${c.dayOfMonth}. ${MONTHS[c.month]}`;
  };
  return (
    <section className="report__list" data-testid="offline-world">
      <h3>
        Wetter &amp; Saison · {world.toDay > world.fromDay ? `${day(world.fromDay)} – ${day(world.toDay)}` : day(world.fromDay)}
      </h3>
      <ul>
        <li>
          <Icon name="weather" size={14} />
          <span>{kinds.slice(0, 4).map(([k, n]) => `${WEATHER_KINDS[k].name} ${formatNumber(n)} ${n === 1 ? 'Tag' : 'Tage'}`).join(' · ')}</span>
        </li>
        {world.seasons.map((s) => (
          <li key={s}>
            <Icon name="calendar" size={14} />
            <span>{SEASON_NAMES[s]} hat begonnen</span>
          </li>
        ))}
        <li>
          <Icon name="snow" size={14} />
          <span>
            Schneehöhe {formatNumber(world.snowMin)}–{formatNumber(world.snowMax)} cm
            {world.closureDays > 0 ? <span className="is-muted"> · {formatNumber(world.closureDays)} {world.closureDays === 1 ? 'Tag' : 'Tage'} mit Sicherheitssperren</span> : null}
          </span>
        </li>
        {world.events.map((e, i) => (
          <li key={`${e.id}-${i}`}>
            <Icon name="event" size={14} />
            <span>
              {EVENTS[e.id].name} durchgeführt
              <span className="is-muted">
                {' '}
                · {formatCHF(e.revenue)} Einnahmen · Ruf +{formatNumber(e.reputation)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
