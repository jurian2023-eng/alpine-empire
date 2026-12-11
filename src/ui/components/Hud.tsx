import { useAppStore } from '../../app/store';
import { formatCHF, formatNumber, formatSignedCHF } from '../../game/format';
import { Icon } from './Icon';

/** Top bar with the six key figures of the resort. */
export function Hud() {
  const money = useAppStore((s) => s.game.money);
  const reputation = useAppStore((s) => s.game.reputation);
  const snowDepth = useAppStore((s) => s.game.snowDepth);
  const eco = useAppStore((s) => s.economy);
  const snowTrend = eco.snowTarget - snowDepth;
  const util = eco.utilization;

  return (
    <header className="hud" aria-label="Kennzahlen">
      <div className="hud__money" data-testid="hud-money">
        <span className="hud__label">Kontostand</span>
        <span className={`hud__money-value ${money < 0 ? 'is-negative' : ''}`}>{formatCHF(money)}</span>
      </div>
      <div className="hud__grid">
        <Kpi icon="trend" label="Netto / Std" testId="hud-net" value={formatSignedCHF(eco.netPerHour)} tone={eco.netPerHour >= 0 ? 'good' : 'bad'} />
        <Kpi icon="users" label="Besucher" unit="/ Std" testId="hud-visitors" value={formatNumber(eco.visitorsPerHour)} />
        <Kpi
          icon="gauge"
          label="Kapazität" unit="/ Std"
          testId="hud-capacity"
          value={formatNumber(eco.capacity)}
          meter={Math.min(1, util)}
          tone={eco.bottleneck !== 'demand' ? 'warn' : undefined}
        />
        <Kpi
          icon="snow"
          label="Schneehöhe"
          testId="hud-snow"
          value={`${Math.round(snowDepth)} cm`}
          suffix={snowDepth < 1 ? '' : snowTrend > 1 ? '↑' : snowTrend < -1 ? '↓' : ''}
        />
        <Kpi icon="star" label="Reputation" testId="hud-reputation" value={`${Math.round(reputation)}`} meter={reputation / 100} />
      </div>
    </header>
  );
}

function Kpi({
  icon,
  label,
  unit,
  value,
  suffix,
  meter,
  tone,
  testId,
}: {
  icon: string;
  label: string;
  unit?: string;
  value: string;
  suffix?: string;
  meter?: number;
  tone?: 'good' | 'bad' | 'warn';
  testId: string;
}) {
  return (
    <div className={`kpi ${tone ? `kpi--${tone}` : ''}`} data-testid={testId}>
      <Icon name={icon} size={16} className="kpi__icon" />
      <div className="kpi__body">
        <span className="kpi__label">
          {label}
          {unit ? <span className="kpi__unit"> {unit}</span> : null}
        </span>
        <span className="kpi__value">
          {value}
          {suffix ? <span className="kpi__suffix">{suffix}</span> : null}
        </span>
        {meter !== undefined ? (
          <span className="kpi__meter" aria-hidden="true">
            <span style={{ width: `${Math.round(Math.max(0, Math.min(1, meter)) * 100)}%` }} />
          </span>
        ) : null}
      </div>
    </div>
  );
}
