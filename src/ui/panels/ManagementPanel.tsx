import { useMemo, useState } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore, type ManagementTab } from '../../app/store';
import { forecastManagement, type ManagementForecast } from '../../game/analysis';
import { autopilotBudget, decisionInterval } from '../../game/autopilot';
import {
  AUTOPILOT,
  AUTOPILOT_PERMISSION_IDS,
  AUTOPILOT_STRATEGY_IDS,
  DEPARTMENT_IDS,
  DEPARTMENTS,
  MAINTENANCE,
  MAINTENANCE_PLAN_IDS,
  MANAGER_IDS,
  MANAGER_SEMINAR,
  MANAGERS,
  MAX_EXTRA_STAFF,
  PROGRAM_IDS,
  PROGRAM_TUNING,
  PROGRAMS,
  STAFF_GROUP_IDS,
  STAFF_GROUPS,
  type AutopilotStrategyId,
  type DepartmentId,
  type ManagerId,
  type ProgramId,
  type StaffGroupId,
} from '../../game/config/staff';
import { formatCHF, formatDuration, formatNumber, formatPercent, formatSignedCHF } from '../../game/format';
import {
  baseStaff,
  groupEffects,
  groupStrength,
  headcount,
  hireCost,
  managementChannels,
  managerUnlocked,
  qualification,
  ruleMet,
  staffSalaries,
  managerSalaries,
  trainingOffer,
} from '../../game/management';
import { describeLogEntry, effectsText, PERMISSION_TEXT, unlockText } from '../../game/managementText';
import type { GameState, ManagementLogEntry } from '../../game/types';
import { ConfirmDialog } from '../components/Modal';
import { Icon } from '../components/Icon';

const TABS: { id: ManagementTab; label: string }[] = [
  { id: 'staff', label: 'Personal' },
  { id: 'departments', label: 'Abteilungen' },
  { id: 'managers', label: 'Manager' },
  { id: 'training', label: 'Schulung' },
  { id: 'autopilot', label: 'Autopilot' },
  { id: 'reports', label: 'Berichte' },
];

const STRATEGY_HINT: Record<AutopilotStrategyId, string> = {
  growth: 'Mehr Gäste und neue Anlagen, auch mit längerer Amortisation.',
  profit: 'Nur Investitionen, die sich schnell bezahlt machen; Preis auf höchsten Gewinn.',
  satisfaction: 'Zufriedene Gäste zuerst – nichts, was das Erlebnis verschlechtert.',
  balanced: 'Gewinn, Wachstum und Zufriedenheit im Gleichgewicht.',
  full_build: 'Baut alle erlaubten Stufen nach und nach aus, die günstigsten zuerst – unabhängig von der Amortisation, aber nie in einen Jahresverlust. Reserve, Limiten und Erlaubnisse gelten weiter.',
};

/** Structural key: forecasts only change when levels, staff, managers, programs, plan or price change. */
function structureKey(g: GameState): string {
  const m = g.management;
  return [
    JSON.stringify(g.upgrades),
    g.construction.projects.map((p) => `${p.id}${p.toLevel}`).join(),
    JSON.stringify(m.staff),
    JSON.stringify(m.managers),
    JSON.stringify(m.programs),
    m.maintenance.plan,
    g.pricing.ticketFactor,
  ].join('|');
}

function useStructure<T>(compute: (g: GameState) => T): T {
  const game = useAppStore((s) => s.game);
  const key = structureKey(game);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => compute(game), [key]);
}

export function ManagementPanel() {
  const tab = useAppStore((s) => s.managementTab);
  return (
    <div className="panel-body" data-testid="management-panel">
      <div className="seg seg--scroll" role="tablist" aria-label="Betrieb">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`seg__btn ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => useAppStore.setState({ managementTab: t.id })}
            data-testid={`mgmt-tab-${t.id}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'staff' ? (
        <Staff />
      ) : tab === 'departments' ? (
        <Departments />
      ) : tab === 'managers' ? (
        <Managers />
      ) : tab === 'training' ? (
        <Training />
      ) : tab === 'autopilot' ? (
        <Autopilot />
      ) : (
        <Reports />
      )}
    </div>
  );
}

function ForecastLine({ f, label }: { f: ManagementForecast; label: string }) {
  const parts = [`${formatSignedCHF(f.netPerHour)}/Std netto`];
  if (Math.abs(f.visitorsPerHour) >= 0.5) parts.push(`${f.visitorsPerHour > 0 ? '+' : '−'}${formatNumber(Math.abs(f.visitorsPerHour))} Gäste/Std`);
  if (Math.abs(f.satisfaction) >= 0.0005) parts.push(`Zufriedenheit ${f.satisfaction > 0 ? '+' : '−'}${(Math.abs(f.satisfaction) * 100).toFixed(1)} Pkt.`);
  return (
    <p className={`mgmt-forecast ${f.netPerHour >= 0 ? 'is-good' : 'is-bad'}`}>
      <Icon name="trend" size={14} />
      <span>
        {label}: {parts.join(' · ')}
      </span>
    </p>
  );
}

// ------------------------------------------------------------------ staff

function Staff() {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const team = headcount(game.upgrades, m);
  const forecasts = useStructure((g) =>
    Object.fromEntries(
      STAFF_GROUP_IDS.map((id) => [
        id,
        STAFF_GROUPS[id].available(g.upgrades) && g.management.staff[id] < MAX_EXTRA_STAFF ? forecastManagement(g, (mm) => (mm.staff[id] += 1)) : null,
      ]),
    ) as Record<StaffGroupId, ManagementForecast | null>,
  );
  const groups = [...STAFF_GROUP_IDS].sort((a, b) => Number(STAFF_GROUPS[b].available(game.upgrades)) - Number(STAFF_GROUPS[a].available(game.upgrades)));

  return (
    <>
      <section className="fin-summary mgmt-summary" data-testid="staff-summary">
        <div>
          <span className="fin-summary__label">Mitarbeitende</span>
          <span className="fin-summary__value" data-testid="staff-total">
            {formatNumber(team.base + team.extra + team.managers)}
          </span>
        </div>
        <div>
          <span className="fin-summary__label">Zusätzlich</span>
          <span className="fin-summary__value is-gold">{formatNumber(team.extra)}</span>
        </div>
        <div>
          <span className="fin-summary__label">Löhne / Std</span>
          <span className="fin-summary__value is-bad" data-testid="staff-payroll">
            {formatCHF(staffSalaries(m) + managerSalaries(m))}
          </span>
        </div>
      </section>
      <p className="panel-intro">
        Die Grundbesetzung ({formatNumber(team.base)} Personen) kommt mit den Anlagen und ist in deren Betriebskosten enthalten. Zusätzliches Personal kostet eine einmalige
        Einstellungsgebühr und einen Stundenlohn – und bringt messbar mehr Leistung, mit abnehmendem Zusatznutzen pro Person.
      </p>
      <div className="cards">
        {groups.map((id) => (
          <StaffCard key={id} id={id} forecast={forecasts[id]} />
        ))}
      </div>
    </>
  );
}

function StaffCard({ id, forecast }: { id: StaffGroupId; forecast: ManagementForecast | null }) {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const def = STAFF_GROUPS[id];
  const available = def.available(game.upgrades);
  const extra = m.staff[id];
  const strength = groupStrength(game.upgrades, m, id);
  const effects = effectsText(groupEffects(game.upgrades, m, id) as Record<string, number>);
  const nextCost = hireCost(m, id, 1);
  const q = qualification(m, id);
  const full = extra >= MAX_EXTRA_STAFF;
  return (
    <article className={`card mgmt-card ${available ? '' : 'is-locked'}`} data-testid={`staff-${id}`}>
      <div className="card__head">
        <div className="card__title">
          <h3>{def.name}</h3>
          <p className="card__tagline">
            {DEPARTMENTS[def.department].name} · {def.role}
          </p>
        </div>
      </div>
      {available ? (
        <>
          <dl className="mgmt-facts">
            <div>
              <dt>Grundbesetzung</dt>
              <dd>{formatNumber(baseStaff(game.upgrades, id))}</dd>
            </div>
            <div>
              <dt>Zusätzlich</dt>
              <dd data-testid={`staff-extra-${id}`}>{formatNumber(extra)}</dd>
            </div>
            <div>
              <dt>Qualifikation</dt>
              <dd>{q} / {PROGRAM_TUNING.maxLevel}</dd>
            </div>
            <div>
              <dt>Lohn</dt>
              <dd>{formatCHF(def.salary)}/Std</dd>
            </div>
          </dl>
          <div className="mgmt-meter" aria-label={`Wirkung ${formatPercent(strength)}`}>
            <span style={{ width: `${Math.round(strength * 100)}%` }} />
          </div>
          <p className="mgmt-effects">{effects.length > 0 ? effects.join(' · ') : `Möglich: ${effectsText(def.effects).join(' · ')}`}</p>
          {forecast && !full ? <ForecastLine f={forecast} label="Eine Person mehr" /> : null}
          <div className="mgmt-actions">
            <button className="btn btn--ghost" disabled={extra <= 0} onClick={() => gameController.dismissStaff(id, 1)} data-testid={`dismiss-${id}`} aria-label={`${def.person} abbauen`}>
              −1
            </button>
            <button className="btn btn--gold" disabled={full || game.money < nextCost} onClick={() => gameController.hireStaff(id, 1)} data-testid={`hire-${id}`}>
              {full ? 'Höchststand' : <>+1 einstellen · {formatCHF(nextCost)}</>}
            </button>
          </div>
        </>
      ) : (
        <p className="card__locked">Noch keine Aufgabe – kommt mit den passenden Anlagen.</p>
      )}
    </article>
  );
}

// ------------------------------------------------------------- departments

function Departments() {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const ceo = m.managers.ceo > 0;
  return (
    <>
      <p className="panel-intro">
        Jede Abteilung bündelt ihr Personal. Mit einer Leitung arbeitet sie besser und darf – mit Geschäftsführer und Autopilot – selbst investieren, soweit du es erlaubst.
      </p>
      <div className="cards">
        {DEPARTMENT_IDS.map((dep) => (
          <DepartmentCard key={dep} id={dep} ceo={ceo} />
        ))}
      </div>
    </>
  );
}

function DepartmentCard({ id, ceo }: { id: DepartmentId; ceo: boolean }) {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const dep = DEPARTMENTS[id];
  const mid = dep.manager;
  const level = m.managers[mid];
  const groups = STAFF_GROUP_IDS.filter((g) => STAFF_GROUPS[g].department === id);
  const people = groups.reduce((s, g) => s + baseStaff(game.upgrades, g) + m.staff[g], 0);
  const salaries = groups.reduce((s, g) => s + m.staff[g] * STAFF_GROUPS[g].salary, 0) + (level > 0 ? MANAGERS[mid].salary : 0);
  return (
    <article className="card mgmt-card" data-testid={`department-${id}`}>
      <div className="card__head">
        <div className="card__title">
          <h3>{dep.name}</h3>
          <p className="card__tagline">
            {level > 0 ? (
              <>
                Leitung: {MANAGERS[mid].name} (Stufe {level})
              </>
            ) : (
              <span className="is-warn">Leitung unbesetzt: {MANAGERS[mid].name}</span>
            )}
          </p>
        </div>
      </div>
      <dl className="mgmt-facts">
        <div>
          <dt>Mitarbeitende</dt>
          <dd>{formatNumber(people)}</dd>
        </div>
        <div>
          <dt>Zusatzlöhne</dt>
          <dd>{formatCHF(salaries)}/Std</dd>
        </div>
      </dl>
      <ul className="mgmt-list">
        {groups.map((g) => (
          <li key={g}>
            <span>{STAFF_GROUPS[g].name}</span>
            <span className="is-muted">
              {formatNumber(baseStaff(game.upgrades, g))} + {formatNumber(m.staff[g])}
            </span>
          </li>
        ))}
      </ul>
      <p className="mgmt-effects">
        {level > 0 && ceo ? 'Autopilot darf hier entscheiden (je nach Berechtigung).' : level > 0 ? 'Mit einem Geschäftsführer kann der Autopilot hier entscheiden.' : 'Ohne Leitung trifft der Autopilot hier keine Entscheidungen.'}
      </p>
    </article>
  );
}

// ---------------------------------------------------------------- managers

function Managers() {
  const game = useAppStore((s) => s.game);
  const hired = MANAGER_IDS.filter((id) => game.management.managers[id] > 0).length;
  const forecasts = useStructure((g) =>
    Object.fromEntries(
      MANAGER_IDS.map((id) => [id, g.management.managers[id] === 0 ? forecastManagement(g, (mm) => (mm.managers[id] = 1)) : null]),
    ) as Record<ManagerId, ManagementForecast | null>,
  );
  return (
    <>
      <p className="panel-intro">
        {hired} von {MANAGER_IDS.length} Positionen besetzt. Manager verbessern ihre Abteilung und schalten die Automatisierung frei; Erfahrung gewinnen sie in
        Führungsseminaren.
      </p>
      <div className="cards">
        {MANAGER_IDS.map((id) => (
          <ManagerCard key={id} id={id} forecast={forecasts[id]} />
        ))}
      </div>
    </>
  );
}

function ManagerCard({ id, forecast }: { id: ManagerId; forecast: ManagementForecast | null }) {
  const game = useAppStore((s) => s.game);
  const [confirm, setConfirm] = useState(false);
  const def = MANAGERS[id];
  const level = game.management.managers[id];
  const unlocked = managerUnlocked(game, id);
  const seminar = level > 0 ? trainingOffer(game, 'seminar', id) : null;
  const running = game.management.training.find((t) => t.kind === 'seminar' && t.id === id);
  const shown = def.effects[Math.max(0, level - 1)];
  return (
    <article className={`card mgmt-card ${level > 0 ? 'is-affordable' : unlocked ? '' : 'is-locked'}`} data-testid={`manager-${id}`}>
      <div className="card__head">
        <div className="card__title">
          <h3>{def.name}</h3>
          <p className="card__tagline">{def.department ? DEPARTMENTS[def.department].name : 'Gesamtleitung'}</p>
        </div>
        <div className="card__level">
          <span className="card__level-num" data-testid={`manager-level-${id}`}>
            {level}
          </span>
          <span className="card__level-max">/ {MANAGER_SEMINAR.maxLevel}</span>
        </div>
      </div>
      <p className="mgmt-effects">{def.duty}</p>
      <p className="mgmt-effects">
        <strong>{level > 0 ? `Wirkung Stufe ${level}:` : 'Wirkung ab Stufe 1:'}</strong> {effectsText(shown).join(' · ')}
        {level > 0 && level < MANAGER_SEMINAR.maxLevel ? <span className="is-muted"> · Stufe {level + 1}: {effectsText(def.effects[level]).join(' · ')}</span> : null}
      </p>
      <dl className="mgmt-facts">
        <div>
          <dt>Einstellung</dt>
          <dd>{formatCHF(def.hireCost)}</dd>
        </div>
        <div>
          <dt>Lohn</dt>
          <dd>{formatCHF(def.salary)}/Std</dd>
        </div>
      </dl>
      {level === 0 && forecast ? <ForecastLine f={forecast} label="Prognose" /> : null}
      {level === 0 && !unlocked ? (
        <ul className="mgmt-unlock" data-testid={`manager-unlock-${id}`}>
          {def.unlock.map((r, i) => (
            <li key={i} className={ruleMet(game, r) ? 'is-done' : ''}>
              <Icon name={ruleMet(game, r) ? 'check' : 'lock'} size={13} />
              {unlockText(r)}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mgmt-actions">
        {level === 0 ? (
          <button className="btn btn--gold" disabled={!unlocked || game.money < def.hireCost} onClick={() => gameController.hireManager(id)} data-testid={`hire-manager-${id}`}>
            {unlocked ? <>Einstellen · {formatCHF(def.hireCost)}</> : 'Noch gesperrt'}
          </button>
        ) : (
          <>
            <button className="btn btn--ghost" onClick={() => setConfirm(true)} data-testid={`dismiss-manager-${id}`}>
              Entlassen
            </button>
            {running ? (
              <button className="btn btn--ghost" disabled>
                Seminar läuft · {formatPercent(running.progress / running.duration)}
              </button>
            ) : seminar && typeof seminar !== 'string' ? (
              <button
                className="btn btn--gold"
                disabled={game.money < seminar.cost || game.management.training.length >= PROGRAM_TUNING.slots}
                onClick={() => gameController.startTraining('seminar', id)}
                data-testid={`seminar-${id}`}
              >
                <span className="btn__label">Seminar · {formatCHF(seminar.cost)}</span>
                <span className="btn__sub">Dauer {formatDuration(seminar.duration)}</span>
              </button>
            ) : (
              <button className="btn btn--ghost" disabled>
                Höchste Stufe
              </button>
            )}
          </>
        )}
      </div>
      {confirm ? (
        <ConfirmDialog
          title={`${def.name} entlassen?`}
          text={
            <p>
              Die Einstellungsgebühr wird nicht erstattet. {id === 'ceo' ? 'Der Autopilot wird ausgeschaltet.' : 'Der Autopilot trifft in dieser Abteilung keine Entscheidungen mehr.'}
            </p>
          }
          confirmLabel="Entlassen"
          danger
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            gameController.dismissManager(id);
          }}
        />
      ) : null}
    </article>
  );
}

// ---------------------------------------------------------------- training

function Training() {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const forecasts = useStructure((g) =>
    Object.fromEntries(
      PROGRAM_IDS.map((id) => {
        const o = trainingOffer(g, 'program', id);
        return [id, typeof o === 'string' ? null : forecastManagement(g, (mm) => (mm.programs[id] = o.toLevel))];
      }),
    ) as Record<ProgramId, ManagementForecast | null>,
  );
  return (
    <>
      <section className="fin-block" data-testid="training-running">
        <h3>
          Laufend ({m.training.length} von {PROGRAM_TUNING.slots} Plätzen)
        </h3>
        {m.training.length === 0 ? (
          <p className="fin-explain is-muted">Keine Weiterbildung in Arbeit.</p>
        ) : (
          <ul className="mgmt-list">
            {m.training.map((t) => (
              <li key={`${t.kind}-${t.id}`}>
                <span>
                  {t.kind === 'program' ? PROGRAMS[t.id as ProgramId].name : `Führungsseminar ${MANAGERS[t.id as ManagerId].name}`} · Stufe {t.toLevel}
                </span>
                <span className="is-muted">noch {formatDuration(Math.max(0, t.duration - t.progress))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="panel-intro">Weiterbildungen laufen von selbst – auch wenn das Spiel geschlossen ist – und heben die Qualifikation der Grundbesetzung und aller Zusatzkräfte.</p>
      <div className="cards">
        {PROGRAM_IDS.map((id) => {
          const def = PROGRAMS[id];
          const offer = trainingOffer(game, 'program', id);
          const level = m.programs[id];
          return (
            <article key={id} className={`card mgmt-card ${offer === 'nothing_to_do' ? 'is-locked' : ''}`} data-testid={`program-${id}`}>
              <div className="card__head">
                <div className="card__title">
                  <h3>{def.name}</h3>
                  <p className="card__tagline">{def.groups.map((g) => STAFF_GROUPS[g].name).join(', ')}</p>
                </div>
                <div className="card__level">
                  <span className="card__level-num">{level}</span>
                  <span className="card__level-max">/ {PROGRAM_TUNING.maxLevel}</span>
                </div>
              </div>
              <p className="mgmt-effects">{def.description}</p>
              {effectsText(def.effects).length > 0 ? <p className="mgmt-effects">Zusätzlich pro Stufe: {effectsText(def.effects).join(' · ')}</p> : null}
              {forecasts[id] ? <ForecastLine f={forecasts[id]!} label={`Stufe ${level + 1}`} /> : null}
              <div className="mgmt-actions">
                {typeof offer === 'string' ? (
                  <button className="btn btn--ghost" disabled>
                    {offer === 'max_reached' ? 'Abgeschlossen' : offer === 'in_training' ? 'Läuft' : 'Keine Teilnehmenden'}
                  </button>
                ) : (
                  <button
                    className="btn btn--gold"
                    disabled={game.money < offer.cost || m.training.length >= PROGRAM_TUNING.slots}
                    onClick={() => gameController.startTraining('program', id)}
                    data-testid={`train-${id}`}
                  >
                    <span className="btn__label">Starten · {formatCHF(offer.cost)}</span>
                    <span className="btn__sub">Dauer {formatDuration(offer.duration)}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

// --------------------------------------------------------------- autopilot

function Choice<T extends number | string>({
  label,
  options,
  value,
  format,
  onChange,
  testId,
  columns,
}: {
  label: string;
  options: readonly T[];
  value: T;
  format: (v: T) => string;
  onChange: (v: T) => void;
  testId: string;
  columns?: number;
}) {
  return (
    <div className="mgmt-choice">
      <span className="mgmt-choice__label">{label}</span>
      <div className={`segmented segmented--wrap ${columns === 2 ? 'segmented--2' : ''}`} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o)} role="radio" aria-checked={value === o} className={value === o ? 'is-active' : ''} onClick={() => onChange(o)} data-testid={`${testId}-${o}`}>
            {format(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Switch({ label, hint, checked, disabled, onChange, testId }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <label className={`toggle ${disabled ? 'is-disabled' : ''}`}>
      <span className="toggle__text">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />
      <span className="toggle__track" aria-hidden="true">
        <span />
      </span>
    </label>
  );
}

/** Compact amounts for option buttons: 10'000, 1 Mio., 1 Mrd. (the label says CHF). */
function amount(v: number): string {
  if (v >= 1e9) return `${formatNumber(v / 1e9)} Mrd.`;
  if (v >= 1e6) return `${formatNumber(v / 1e6)} Mio.`;
  return formatNumber(v);
}
const chf = (v: number) => (v === 0 ? 'keine' : amount(v));

function Autopilot() {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const ap = m.autopilot;
  const ceo = m.managers.ceo > 0;
  const budget = autopilotBudget(game);
  const set = gameController.updateAutopilot.bind(gameController);
  const nextIn = Math.max(0, m.nextDecisionAt - game.simTime);

  return (
    <>
      <section className="set-block mgmt-autopilot" data-testid="autopilot-main">
        <h3>Alpine Autopilot</h3>
        {!ceo ? (
          <p className="fin-explain" data-testid="autopilot-needs-ceo">
            Der Autopilot braucht einen <strong>Geschäftsführer</strong>. Freischaltung: {MANAGERS.ceo.unlock.map(unlockText).join(', ')}.
          </p>
        ) : (
          <p className="fin-explain">
            Der Geschäftsführer entscheidet alle {formatDuration(decisionInterval(game))} über höchstens eine Investition – nur in Abteilungen mit Leitung und nur mit deinen
            Berechtigungen. Deine eigenen Entscheidungen gehen immer vor.
          </p>
        )}
        <Switch label="Autopilot aktiv" checked={ap.enabled} disabled={!ceo} onChange={(v) => set({ enabled: v })} testId="autopilot-enabled" />
        <Switch
          label="Auch während der Abwesenheit"
          hint="Entscheidet in der Offline-Berechnung (bis 24 Std.) nach denselben Regeln"
          checked={ap.offline}
          disabled={!ceo}
          onChange={(v) => set({ offline: v })}
          testId="autopilot-offline"
        />
        <Choice
          label="Strategie"
          options={AUTOPILOT_STRATEGY_IDS}
          value={ap.strategy}
          format={(v) => AUTOPILOT.strategies[v].name.replace(' maximieren', '')}
          onChange={(v) => set({ strategy: v })}
          testId="strategy"
          columns={2}
        />
        <p className="set-note">{STRATEGY_HINT[ap.strategy]}</p>
      </section>

      <section className="set-block" data-testid="autopilot-permissions">
        <h3>Berechtigungen</h3>
        <p className="set-note">Grundbetrieb läuft immer. Ohne Berechtigung investiert der Autopilot nichts.</p>
        {AUTOPILOT_PERMISSION_IDS.map((p) => (
          <Switch key={p} label={PERMISSION_TEXT[p].label} hint={PERMISSION_TEXT[p].hint} checked={ap.permissions[p]} onChange={(v) => set({ permissions: { ...ap.permissions, [p]: v } })} testId={`perm-${p}`} />
        ))}
      </section>

      <section className="set-block" data-testid="autopilot-safety">
        <h3>Finanzielle Sicherheit</h3>
        <div className="fin-summary mgmt-summary mgmt-budget">
          <div>
            <span className="fin-summary__label">Reserve</span>
            <span className="fin-summary__value" data-testid="autopilot-reserve">
              {formatCHF(budget.reserve)}
            </span>
          </div>
          <div>
            <span className="fin-summary__label">Max. Investition</span>
            <span className="fin-summary__value is-gold" data-testid="autopilot-budget">
              {formatCHF(budget.budget)}
            </span>
          </div>
          <div>
            <span className="fin-summary__label">Heute investiert</span>
            <span className="fin-summary__value">{formatCHF(ap.dailyLimit - budget.dayLeft)}</span>
          </div>
        </div>
        <p className="set-note" data-testid="autopilot-reserve-text">
          Reserve = das Grössere von {ap.reserveHours} Std. Betriebskosten ({formatCHF(budget.costsPerHour)}/Std inkl. bestellter Anlagen) und dem Mindestguthaben. Sie wird nie
          angetastet; jede Investition nutzt höchstens {formatPercent(ap.maxShare)} des Betrags darüber.
          {ap.enabled && ceo ? <> Nächste Entscheidung in {formatDuration(nextIn).replace(/\.$/, '')}.</> : null}
        </p>
        <Choice label="Reserve (Betriebsstunden)" options={AUTOPILOT.reserveHoursOptions} value={ap.reserveHours as (typeof AUTOPILOT.reserveHoursOptions)[number]} format={(v) => (v === 0 ? 'keine' : `${v} Std`)} onChange={(v) => set({ reserveHours: v })} testId="reserve" />
        <Choice label="Mindestguthaben (CHF)" options={AUTOPILOT.minBalanceOptions} value={ap.minBalance as (typeof AUTOPILOT.minBalanceOptions)[number]} format={chf} onChange={(v) => set({ minBalance: v })} testId="minbalance" />
        <Choice label="Anteil pro Investition" options={AUTOPILOT.maxShareOptions} value={ap.maxShare as (typeof AUTOPILOT.maxShareOptions)[number]} format={(v) => formatPercent(v)} onChange={(v) => set({ maxShare: v })} testId="share" />
        <Choice label="Höchstbetrag pro Investition (CHF)" options={AUTOPILOT.maxInvestmentOptions} value={ap.maxInvestment as (typeof AUTOPILOT.maxInvestmentOptions)[number]} format={(v) => (v === 0 ? 'ohne' : amount(v))} onChange={(v) => set({ maxInvestment: v })} testId="maxinvest" />
        <Choice label="Tageslimit (CHF)" options={AUTOPILOT.dailyLimitOptions} value={ap.dailyLimit as (typeof AUTOPILOT.dailyLimitOptions)[number]} format={chf} onChange={(v) => set({ dailyLimit: v })} testId="daylimit" />
      </section>

      <Maintenance />
    </>
  );
}

function Maintenance() {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const condition = m.maintenance.condition;
  const reliability = managementChannels(game).reliability;
  return (
    <section className="set-block" data-testid="maintenance">
      <h3>Wartung</h3>
      <dl className="facts">
        <div>
          <dt>Zustand der Anlagen</dt>
          <dd data-testid="maintenance-condition">{formatPercent(condition)}</dd>
        </div>
        <div>
          <dt>Liftverfügbarkeit</dt>
          <dd>{formatSignedPercent(MAINTENANCE.capacityPerCondition * (condition - MAINTENANCE.start))}</dd>
        </div>
        <div>
          <dt>Bonus Technik</dt>
          <dd>+{(reliability * 100).toFixed(1)} Pkt.</dd>
        </div>
      </dl>
      <Choice
        label="Wartungsplan"
        options={MAINTENANCE_PLAN_IDS}
        value={m.maintenance.plan}
        format={(v) => MAINTENANCE.plans[v].name}
        onChange={(v) => gameController.setMaintenancePlan(v)}
        testId="plan"
      />
      <p className="set-note">
        {MAINTENANCE.plans[m.maintenance.plan].description} Kosten × {MAINTENANCE.plans[m.maintenance.plan].costFactor.toFixed(2).replace('.', ',')}. Der Zustand ändert sich langsam
        (Stunden); mit Standard oder Intensiv sinkt er nie unter den Ausgangswert – Abwesenheit führt nicht zu Ausfällen.
      </p>
    </section>
  );
}

function formatSignedPercent(v: number): string {
  if (Math.abs(v) < 0.0005) return '±0 %';
  return `${v > 0 ? '+' : '−'}${formatPercent(Math.abs(v))}`;
}

// ----------------------------------------------------------------- reports

export function LogList({ entries, testId }: { entries: ManagementLogEntry[]; testId: string }) {
  const simNow = useAppStore((s) => s.game.simTime);
  return (
    <ul className="mgmt-log" data-testid={testId}>
      {entries.map((e, i) => {
        const d = describeLogEntry(e);
        return (
          <li key={`${e.t}-${i}`}>
            <strong>{d.title}</strong>
            <span>{d.reason}</span>
            <small className="is-muted">
              {simNow - e.t < 60 ? 'eben' : `vor ${formatDuration(simNow - e.t)}`} · {d.strategy}
              {e.offline ? ' · während der Abwesenheit' : ''}
            </small>
          </li>
        );
      })}
    </ul>
  );
}

function Reports() {
  const game = useAppStore((s) => s.game);
  const m = game.management;
  const log = [...m.log].reverse();
  const invested = m.log.reduce((s, e) => s + e.cost, 0);
  return (
    <>
      <section className="fin-summary mgmt-summary">
        <div>
          <span className="fin-summary__label">Entscheidungen</span>
          <span className="fin-summary__value">{formatNumber(m.log.length)}</span>
        </div>
        <div>
          <span className="fin-summary__label">Investiert (Liste)</span>
          <span className="fin-summary__value is-gold">{formatCHF(invested)}</span>
        </div>
        <div>
          <span className="fin-summary__label">Autopilot</span>
          <span className="fin-summary__value">{m.autopilot.enabled && m.managers.ceo > 0 ? 'aktiv' : 'aus'}</span>
        </div>
      </section>
      <p className="panel-intro">Die letzten {AUTOPILOT.logSize} automatischen Entscheidungen mit Begründung – neueste zuerst.</p>
      {log.length === 0 ? <p className="fin-explain is-muted" data-testid="log-empty">Noch keine automatischen Entscheidungen.</p> : <LogList entries={log} testId="management-log" />}
    </>
  );
}
