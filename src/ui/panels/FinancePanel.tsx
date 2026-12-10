import { useAppStore } from '../../app/store';
import { formatCHF, formatDuration, formatNumber, formatPercent, formatSignedCHF } from '../../game/format';

const BOTTLENECK_LABEL = { lift: 'Schlepplift', parking: 'Parkplatz', demand: 'Nachfrage' } as const;

export function FinancePanel() {
  const eco = useAppStore((s) => s.economy);
  const stats = useAppStore((s) => s.game.stats);
  const maxItem = Math.max(1, eco.grossPerHour, eco.costsPerHour);

  return (
    <div className="panel-body" data-testid="finance-panel">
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
          <span className="fin-summary__value is-gold" data-testid="finance-net">{formatSignedCHF(eco.netPerHour)}</span>
        </div>
      </section>

      <section className="fin-block">
        <h3>Einnahmen</h3>
        {eco.revenue.map((r) => (
          <Row key={r.id} label={r.label} value={formatCHF(r.perHour)} share={r.perHour / maxItem} tone="good" />
        ))}
      </section>

      <section className="fin-block">
        <h3>Betriebskosten</h3>
        {eco.costs
          .filter((c) => c.perHour > 0.5)
          .map((c) => (
            <Row key={c.id} label={c.label} value={formatCHF(c.perHour)} share={c.perHour / maxItem} tone="bad" />
          ))}
      </section>

      <section className="fin-block">
        <h3>Betrieb</h3>
        <dl className="facts">
          <Fact label="Ticketpreis" value={formatCHF(eco.ticketPrice)} />
          <Fact label="Umsatz pro Gast" value={formatCHF(eco.revenuePerVisitor)} />
          <Fact label="Nachfrage" value={`${formatNumber(eco.demand)} /Std`} />
          <Fact label="Kapazität" value={`${formatNumber(eco.capacity)} /Std`} />
          <Fact label="Auslastung" value={formatPercent(eco.utilization)} />
          <Fact label="Engpass" value={BOTTLENECK_LABEL[eco.bottleneck]} />
          <Fact label="Zufriedenheit" value={formatPercent(eco.satisfaction)} />
          <Fact label="Schneequalität" value={formatPercent(eco.snowQuality)} />
        </dl>
      </section>

      <section className="fin-block">
        <h3>Gesamtbilanz</h3>
        <dl className="facts">
          <Fact label="Besucher gesamt" value={formatNumber(Math.floor(stats.totalVisitors))} />
          <Fact label="Umsatz gesamt" value={formatCHF(stats.totalRevenue)} />
          <Fact label="Kosten gesamt" value={formatCHF(stats.totalCosts)} />
          <Fact label="Ausbauten" value={formatNumber(stats.upgradesBought)} />
          <Fact label="Spielzeit" value={formatDuration(stats.onlineSeconds)} />
          <Fact label="Offline-Betrieb" value={formatDuration(stats.offlineSeconds)} />
        </dl>
      </section>
    </div>
  );
}

function Row({ label, value, share, tone }: { label: string; value: string; share: number; tone: 'good' | 'bad' }) {
  return (
    <div className="fin-row">
      <div className="fin-row__top">
        <span>{label}</span>
        <span className="fin-row__value">{value}</span>
      </div>
      <div className={`fin-row__bar fin-row__bar--${tone}`}>
        <span style={{ width: `${Math.max(1, Math.min(100, share * 100))}%` }} />
      </div>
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
