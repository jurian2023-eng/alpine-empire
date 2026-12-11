import { useMemo, useState } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { bestPriceFactor, forecastPrice, investmentOverview, steadyFor } from '../../game/analysis';
import { BALANCE } from '../../game/config/balance';
import { SEGMENTS } from '../../game/config/guests';
import { UPGRADES } from '../../game/config/upgrades';
import { formatCHF, formatDecimal, formatDuration, formatNumber, formatPercent, formatSignedCHF } from '../../game/format';
import { operations } from '../../game/operations';
import { progressionStatus } from '../../game/progression';
import type { Economy, HistorySample } from '../../game/types';
import { Chart, type ChartPoint } from '../components/Chart';
import { Icon } from '../components/Icon';
import { BOTTLENECK_LABEL, bottleneckSentence, paybackText } from '../explain';

type Tab = 'overview' | 'history' | 'guests' | 'price' | 'invest';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Übersicht' },
  { id: 'history', label: 'Verlauf' },
  { id: 'guests', label: 'Gäste' },
  { id: 'price', label: 'Preis' },
  { id: 'invest', label: 'Anlagen' },
];

export function FinancePanel() {
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <div className="panel-body" data-testid="finance-panel">
      <div className="seg" role="tablist" aria-label="Finanzbereich">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`seg__btn ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => setTab(t.id)}
            data-testid={`fin-tab-${t.id}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'overview' ? <Overview /> : tab === 'history' ? <History /> : tab === 'guests' ? <Guests /> : tab === 'price' ? <Price /> : <Investments />}
    </div>
  );
}

// ------------------------------------------------------------------ overview

function Overview() {
  const eco = useAppStore((s) => s.economy);
  const game = useAppStore((s) => s.game);
  const maxItem = Math.max(1, eco.grossPerHour, eco.costsPerHour);
  const stats = game.stats;
  const ops = operations(game, eco);
  const prog = progressionStatus(game);
  const perGuestRevenue = eco.visitorsPerHour > 0 ? eco.grossPerHour / eco.visitorsPerHour : 0;
  const perGuestVariable = eco.visitorsPerHour > 0 ? eco.variableCostsPerHour / eco.visitorsPerHour : 0;

  return (
    <>
      <section className="fin-summary">
        <div>
          <span className="fin-summary__label">Einnahmen / Std</span>
          <span className="fin-summary__value is-good">{formatCHF(eco.grossPerHour)}</span>
        </div>
        <div>
          <span className="fin-summary__label">Kosten / Std</span>
          <span className="fin-summary__value is-bad">{formatCHF(eco.costsPerHour)}</span>
        </div>
        <div>
          <span className="fin-summary__label">Netto / Std</span>
          <span className="fin-summary__value is-gold" data-testid="finance-net">
            {formatSignedCHF(eco.netPerHour)}
          </span>
        </div>
      </section>

      <section className="fin-block">
        <h3>Einnahmen nach Bereich</h3>
        {eco.revenue.map((r) => (
          <Row key={r.id} label={r.label} value={formatCHF(r.perHour)} share={r.perHour / maxItem} tone="good" note={r.perHour < 0.5 ? revenueNote(r.id) : undefined} />
        ))}
      </section>

      <section className="fin-block">
        <h3>Kosten nach Bereich</h3>
        {eco.costs
          .filter((c) => c.perHour > 0.5)
          .map((c) => (
            <Row
              key={c.id}
              label={c.label}
              value={formatCHF(c.perHour)}
              share={c.perHour / maxItem}
              tone="bad"
              note={c.variablePerHour > 0.5 ? `davon ${formatCHF(c.variablePerHour)} abhängig von der Gästezahl` : 'fix – fällt auch ohne Gäste an'}
            />
          ))}
        <p className="fin-explain" data-testid="fin-relation">
          Jeder beförderte Gast bringt im Schnitt {formatCHF(perGuestRevenue)} ein und verursacht {formatCHF(perGuestVariable)} variable Kosten (Personal, Strom, Waren).
          Mehr Gäste erhöhen also Einnahmen <em>und</em> einen Teil der Kosten; die Fixkosten von {formatCHF(eco.costsPerHour - eco.variableCostsPerHour)}/Std
          hängen nur davon ab, was gebaut ist.
        </p>
      </section>

      <section className="fin-block">
        <h3>Engpass</h3>
        <p className="fin-explain" data-testid="fin-bottleneck">
          <strong>{BOTTLENECK_LABEL[eco.bottleneck]}:</strong> {bottleneckSentence(eco)}
        </p>
      </section>

      <section className="fin-block">
        <h3>Läuft automatisch</h3>
        <ul className="ops">
          {ops.map((o) => (
            <li key={o.id} className={o.active ? 'is-on' : ''}>
              <Icon name={o.active ? 'check' : 'clock'} size={14} />
              <span className="ops__label">{o.label}</span>
              <span className="ops__detail">{o.detail}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="fin-block" data-testid="fin-stage">
        <h3>Entwicklung des Skigebiets</h3>
        <p className="fin-explain">
          Stufe {prog.index + 1}: <strong>{prog.current.name}</strong> – {prog.current.description}
        </p>
        {prog.next ? (
          prog.next.planned ? (
            <p className="fin-explain is-muted">Nächste Stufe „{prog.next.name}“: {prog.next.description}</p>
          ) : (
            <>
              <p className="fin-explain">Nächste Stufe: {prog.next.name}</p>
              {prog.goals.map((g) => (
                <Row key={g.label} label={g.label} value={g.done ? 'erreicht' : formatPercent(g.progress)} share={g.progress} tone="good" />
              ))}
            </>
          )
        ) : null}
      </section>

      <section className="fin-block">
        <h3>Gesamtbilanz</h3>
        <dl className="facts">
          <Fact label="Gäste gesamt" value={formatNumber(Math.floor(stats.totalVisitors))} />
          <Fact label="Umsatz gesamt" value={formatCHF(stats.totalRevenue)} />
          <Fact label="Kosten gesamt" value={formatCHF(stats.totalCosts)} />
          <Fact label="Ausbauten" value={formatNumber(stats.upgradesBought)} />
          <Fact label="Spielzeit" value={formatDuration(stats.onlineSeconds)} />
          <Fact label="Offline-Betrieb" value={formatDuration(stats.offlineSeconds)} />
        </dl>
      </section>
    </>
  );
}

function revenueNote(id: string): string | undefined {
  if (id === 'kiosk') return 'Erst mit dem Kiosk';
  if (id === 'parking') return 'Erst ab Parkplatz-Stufe 1 (Gebühren)';
  return undefined;
}

// ------------------------------------------------------------------- history

function ago(simNow: number, t: number): string {
  const s = Math.max(0, simNow - t);
  if (s < 60) return 'jetzt';
  return `vor ${formatDuration(s)}`;
}

function History() {
  const history = useAppStore((s) => s.game.history);
  const simNow = useAppStore((s) => s.game.simTime);
  const perHour = (x: HistorySample, v: number) => (x.s > 0 ? (v * 3600) / x.s : 0);
  const net: ChartPoint[] = history.samples.map((x) => ({ label: ago(simNow, x.t), value: perHour(x, x.revenue - x.costs) }));
  const visitors: ChartPoint[] = history.samples.map((x) => ({ label: ago(simNow, x.t), value: perHour(x, x.visitors) }));
  const satisfaction: ChartPoint[] = history.samples.map((x) => ({ label: ago(simNow, x.t), value: x.satisfaction }));
  const days: ChartPoint[] = history.days.map((d) => ({ label: ago(simNow, d.t), value: d.revenue - d.costs }));
  const lastDay = history.days[history.days.length - 1];
  const sampleMin = BALANCE.history.sampleSeconds / 60;

  return (
    <>
      <p className="panel-intro">
        Je ein Messpunkt pro {sampleMin} Minuten Betrieb, gespeichert für die letzten {(BALANCE.history.maxSamples * BALANCE.history.sampleSeconds) / 3600} Stunden – auch während du offline bist. Tippe in ein Diagramm, um
        einzelne Werte zu lesen.
      </p>
      <Chart title="Netto pro Stunde" points={net} format={(v) => formatSignedCHF(v)} color="var(--c-gold)" testId="chart-net" />
      <Chart title="Beförderte Gäste pro Stunde" points={visitors} format={(v) => formatNumber(v)} color="var(--c-ice)" testId="chart-visitors" />
      <Chart title="Zufriedenheit" points={satisfaction} format={(v) => formatPercent(v)} color="var(--c-good)" domain={[0, 1]} testId="chart-satisfaction" />
      <Chart
        title={`Netto pro Tag (letzte ${BALANCE.history.maxDays})`}
        points={days}
        format={(v) => formatSignedCHF(v)}
        color="var(--c-gold)"
        kind="bar"
        testId="chart-days"
        empty="Der erste Tagesabschluss erscheint nach 24 Stunden Betrieb."
      />
      {lastDay ? (
        <section className="fin-block">
          <h3>Letzter Tagesabschluss</h3>
          <dl className="facts">
            <Fact label="Gäste" value={formatNumber(lastDay.visitors)} />
            <Fact label="Einnahmen" value={formatCHF(lastDay.revenue)} />
            <Fact label="davon Skipässe" value={formatCHF(lastDay.revenueBy.tickets)} />
            <Fact label="davon Kiosk" value={formatCHF(lastDay.revenueBy.kiosk)} />
            <Fact label="davon Parkplatz" value={formatCHF(lastDay.revenueBy.parking)} />
            <Fact label="Kosten" value={formatCHF(lastDay.costs)} />
            <Fact label="Netto" value={formatSignedCHF(lastDay.revenue - lastDay.costs)} />
            <Fact label="Ø Zufriedenheit" value={formatPercent(lastDay.satisfaction)} />
          </dl>
        </section>
      ) : null}
      {history.samples.length > 0 ? (
        <details className="fin-table">
          <summary>Werte als Tabelle</summary>
          <table>
            <thead>
              <tr>
                <th>Zeit</th>
                <th>Gäste/Std</th>
                <th>Netto/Std</th>
                <th>Zufr.</th>
              </tr>
            </thead>
            <tbody>
              {history.samples
                .slice(-12)
                .reverse()
                .map((x) => (
                  <tr key={x.t}>
                    <td>{ago(simNow, x.t)}</td>
                    <td>{formatNumber(perHour(x, x.visitors))}</td>
                    <td>{formatSignedCHF(perHour(x, x.revenue - x.costs))}</td>
                    <td>{formatPercent(x.satisfaction)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      ) : null}
    </>
  );
}

// -------------------------------------------------------------------- guests

function Guests() {
  const eco = useAppStore((s) => s.economy);
  const n = formatNumber;
  return (
    <>
      <section className="fin-block">
        <h3>Vom Interesse zum Liftticket</h3>
        <ol className="flow" data-testid="guest-flow">
          <FlowStep label="Möchten kommen (Angebot, Ruf, Preis, Schnee)" value={eco.potentialDemand} />
          <FlowStep label="bleiben wegen Wartezeit weg" value={-eco.lostToWaiting} minor />
          {eco.lostToWaiting >= 0.5 ? <FlowStep label="Kommen trotzdem (Nachfrage)" value={eco.demand} /> : null}
          <FlowStep label="finden keinen Parkplatz" value={-eco.lostAtParking} minor />
          <FlowStep label="kommen nicht auf den Lift" value={-eco.lostAtLift} minor />
          <FlowStep label="Befördert (zahlende Gäste)" value={eco.visitorsPerHour} strong />
        </ol>
      </section>

      <section className="fin-block">
        <h3>Kapazitäten</h3>
        <dl className="facts">
          <Fact label="Lifte (Förderleistung)" value={`${n(eco.liftCapacity)} /Std`} />
          <Fact label="Auslastung Lifte" value={formatPercent(Math.min(eco.liftLoad, 9.99))} />
          <Fact label="Wartezeit" value={`ca. ${Math.round(eco.waitMinutes)} Min.`} />
          <Fact label="Parkplatz (Autogäste)" value={`${n(eco.carGuestsPerHour)} / ${n(eco.parkingCapacity)}`} />
          <Fact label="Pisten (komfortabel)" value={`${n(eco.pisteCapacity)} /Std`} />
          <Fact label="Auslastung Pisten" value={formatPercent(eco.pisteLoad)} />
          <Fact label="Kapazität gesamt" value={`${n(eco.capacity)} /Std`} />
          <Fact label="Wirtschaftliche Auslastung" value={formatPercent(eco.utilization)} />
        </dl>
        <p className="fin-explain">
          Die Kapazität gesamt ist das, was Parkplatz und Lifte zusammen mit der heutigen Gästemischung schaffen. Die wirtschaftliche Auslastung zeigt, wie viel davon tatsächlich zahlende
          Gäste sind. Volle Pisten senken die Zufriedenheit, begrenzen aber nicht die Zahl der Gäste.
        </p>
      </section>

      <section className="fin-block">
        <h3>Gästegruppen</h3>
        <div className="segments" data-testid="segments">
          {eco.segments.map((g) => (
            <article key={g.id} className="segment">
              <div className="segment__top">
                <strong>{g.label}</strong>
                <span>
                  {n(g.visitors)} /Std · {formatPercent(eco.visitorsPerHour > 0 ? g.visitors / eco.visitorsPerHour : 0)}
                </span>
              </div>
              <div className="segment__meta">
                <span>Zufriedenheit {formatPercent(g.satisfaction)}</span>
                <span>{formatCHF(g.revenuePerGuest)} pro Gast</span>
              </div>
              <p className="segment__needs">{SEGMENTS[g.id].needs}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

function FlowStep({ label, value, minor, strong }: { label: string; value: number; minor?: boolean; strong?: boolean }) {
  if (minor && Math.abs(value) < 0.5) return null;
  return (
    <li className={`flow__step ${minor ? 'is-minor' : ''} ${strong ? 'is-strong' : ''}`}>
      <span>{label}</span>
      <span className="flow__value">{minor ? `−${formatNumber(Math.abs(value))}` : formatNumber(value)} /Std</span>
    </li>
  );
}

// --------------------------------------------------------------------- price

function Price() {
  const game = useAppStore((s) => s.game);
  const current = game.pricing.ticketFactor;
  const [draft, setDraft] = useState(current);
  const p = BALANCE.pricing;
  const f = useMemo(() => forecastPrice(game, draft), [game, draft]);
  const best = useMemo(() => bestPriceFactor(game), [game]);
  const changed = Math.abs(draft - current) > 1e-9;

  return (
    <>
      <p className="panel-intro">
        Der Richtpreis ergibt sich aus deinem Angebot (Kasse, Pisten). Abweichungen davon ändern, wie viele Gäste kommen und wie zufrieden sie sind. Die Prognose rechnet langfristig –
        mit eingependeltem Ruf.
      </p>
      <section className="fin-block price" data-testid="price-panel">
        <div className="price__row">
          <span>Richtpreis Tageskarte</span>
          <strong>{formatCHF(f.before.referencePrice)}</strong>
        </div>
        <div className="price__row">
          <span>Aktueller Preis</span>
          <strong data-testid="price-current">
            {formatCHF(f.before.ticketPrice)} ({formatPercent(current)})
          </strong>
        </div>
        <label className="price__slider">
          <span>
            Neuer Preis: <strong data-testid="price-draft">{formatCHF(f.after.ticketPrice)}</strong> ({formatPercent(draft)} des Richtpreises)
          </span>
          <input
            type="range"
            min={p.minFactor * 100}
            max={p.maxFactor * 100}
            step={p.step * 100}
            value={Math.round(draft * 100)}
            onChange={(e) => setDraft(Number(e.target.value) / 100)}
            data-testid="price-slider"
            aria-label="Ticketpreis in Prozent des Richtpreises"
          />
          <span className="price__scale">
            <span>{formatPercent(p.minFactor)}</span>
            <span>{formatPercent(p.maxFactor)}</span>
          </span>
        </label>
        <dl className="card__effects price__forecast" data-testid="price-forecast">
          <div>
            <dt>Beförderte Gäste</dt>
            <dd>
              {formatNumber(f.before.visitorsPerHour)} <span className="arrow">→</span> <strong>{formatNumber(f.after.visitorsPerHour)}</strong> /Std
            </dd>
          </div>
          <div>
            <dt>Zufriedenheit</dt>
            <dd>
              {formatPercent(f.before.satisfaction)} <span className="arrow">→</span> <strong>{formatPercent(f.after.satisfaction)}</strong>
            </dd>
          </div>
          <div>
            <dt>Wartezeit</dt>
            <dd>
              {Math.round(f.before.waitMinutes)} <span className="arrow">→</span> <strong>{Math.round(f.after.waitMinutes)}</strong> Min.
            </dd>
          </div>
          <div className="card__gain">
            <dt>Gewinn langfristig</dt>
            <dd className={f.deltaNet >= 0.5 ? 'is-good' : f.deltaNet <= -0.5 ? 'is-bad' : ''} data-testid="price-delta">
              {formatSignedCHF(f.deltaNet)} /Std
            </dd>
          </div>
        </dl>
        <p className="fin-explain">{priceExplanation(f.before, f.after, draft, current)}</p>
        <p className="fin-explain is-muted">
          Bester Preis für den Gewinn laut Prognose: {formatPercent(best)} ({formatCHF(steadyFor(game.upgrades, best).ticketPrice)}).
        </p>
        <div className="price__actions">
          <button className="btn btn--ghost" onClick={() => setDraft(p.defaultFactor)} disabled={draft === p.defaultFactor} data-testid="price-reset">
            Richtpreis
          </button>
          <button className={`btn ${changed ? 'btn--gold' : ''}`} disabled={!changed} onClick={() => gameController.setTicketFactor(draft)} data-testid="price-apply">
            Preis übernehmen
          </button>
        </div>
      </section>
    </>
  );
}

function priceExplanation(before: Economy, after: Economy, draft: number, current: number): string {
  if (Math.abs(draft - current) < 1e-9) return 'Verschiebe den Regler, um die Wirkung eines anderen Preises zu sehen, bevor du ihn übernimmst.';
  const up = draft > current;
  if (up && before.bottleneck === 'lift' && after.visitorsPerHour >= before.visitorsPerHour - 1) {
    return 'Die Lifte sind voll: Ein etwas höherer Preis kostet kaum Gäste, verkürzt aber die Warteschlangen und bringt mehr pro Ticket.';
  }
  if (up) return 'Höherer Preis: mehr pro Gast, aber weniger Gäste – vor allem Familien und Anfänger sind preisempfindlich. Zu teuer senkt die Zufriedenheit und damit langfristig den Ruf.';
  if (before.bottleneck !== 'demand') return 'Günstiger lockt mehr Gäste an – aber die Anlagen sind schon voll. Es entstehen vor allem längere Warteschlangen.';
  return 'Günstiger lockt mehr Gäste an und steigert die Zufriedenheit leicht, jeder Gast bringt aber weniger ein. Mehr Gäste verursachen auch mehr variable Kosten.';
}

// --------------------------------------------------------------- investments

function Investments() {
  const game = useAppStore((s) => s.game);
  const eco = useAppStore((s) => s.economy);
  const overview = useMemo(() => investmentOverview(game), [game]);
  const max = Math.max(1, ...overview.lines.map((l) => l.invested));
  const paybackAll = eco.netPerHour > 0 ? overview.total / eco.netPerHour : null;

  return (
    <>
      <section className="fin-summary">
        <div>
          <span className="fin-summary__label">Investiert</span>
          <span className="fin-summary__value" data-testid="invest-total">
            {formatCHF(overview.total)}
          </span>
        </div>
        <div>
          <span className="fin-summary__label">Ausbaustufen</span>
          <span className="fin-summary__value">
            {overview.levels} / {overview.maxLevels}
          </span>
        </div>
        <div>
          <span className="fin-summary__label">Amortisiert in</span>
          <span className="fin-summary__value is-gold">{paybackText(paybackAll)}</span>
        </div>
      </section>
      <section className="fin-block">
        <h3>Investitionen nach Anlage</h3>
        {overview.lines.map((l) => (
          <Row
            key={l.id}
            label={`${UPGRADES[l.id].name} · Stufe ${l.level}/${UPGRADES[l.id].maxLevel}`}
            value={formatCHF(l.invested)}
            share={l.invested / max}
            tone="good"
          />
        ))}
        <p className="fin-explain">
          Heute sind Anlagen für insgesamt {formatCHF(overview.totalPossible)} verfügbar ({formatDecimal((overview.total / Math.max(1, overview.totalPossible)) * 100)} % investiert). Höhere Stufen
          werden deutlich teurer – sie lohnen sich, wenn das Skigebiet gross genug ist, um sie auszulasten.
        </p>
      </section>
    </>
  );
}

// -------------------------------------------------------------------- shared

function Row({ label, value, share, tone, note }: { label: string; value: string; share: number; tone: 'good' | 'bad'; note?: string }) {
  return (
    <div className="fin-row">
      <div className="fin-row__top">
        <span>{label}</span>
        <span className="fin-row__value">{value}</span>
      </div>
      <div className={`fin-row__bar fin-row__bar--${tone}`}>
        <span style={{ width: `${Math.max(1, Math.min(100, share * 100))}%` }} />
      </div>
      {note ? <span className="fin-row__note">{note}</span> : null}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

