import { useMemo, useState } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import {
  EVENTS,
  MONTH_SEASON,
  MONTHS,
  MONTHS_SHORT,
  SEASON_NAMES,
  SNOW,
  SNOW_ZONE_NAMES,
  SNOW_ZONES,
  WEATHER_KINDS,
  type WeatherId,
} from '../../game/config/world';
import { formatCHF, formatPercent } from '../../game/format';
import type { GameState } from '../../game/types';
import { calendarAt, calendarOfDay, eventChoices, forecast, forecastDays, weatherOn, zoneOpen, type EventBlock } from '../../game/world';
import { Icon } from './Icon';

/** Icon per weather kind (the icon set has no emoji – line icons only). */
export const WEATHER_ICON: Record<WeatherId, string> = {
  sunny: 'sun',
  light_clouds: 'cloud',
  overcast: 'cloud',
  light_snow: 'snow',
  heavy_snow: 'snow',
  fog: 'fog',
  wind: 'wind',
  blizzard: 'storm',
  rain: 'rain',
  thunderstorm: 'bolt',
};

const BLOCK_TEXT: Record<EventBlock, string> = {
  season: 'Nicht in dieser Jahreszeit',
  requires: 'Anlagen fehlen',
  planned: 'Bereits geplant',
  busy: 'Zwei Anlässe laufen',
  cooldown: 'Fand kürzlich statt',
  money: 'Zu wenig Guthaben',
};

const HAZARD_TEXT = ['', 'gering', 'mässig', 'erheblich', 'gross', 'sehr gross'];

function temp(value: number): string {
  const r = Math.round(value);
  return `${r < 0 ? '−' : ''}${Math.abs(r)} °C`;
}

function dateLabel(day: number): string {
  const c = calendarOfDay(day);
  return `${c.dayOfMonth}. ${MONTHS_SHORT[c.month]}`;
}

/** Compact weather chip in the world view: date, weather icon, mountain temperature. */
export function WeatherChip({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const world = useAppStore((s) => s.game.world);
  const simTime = useAppStore((s) => s.game.simTime);
  const cal = calendarAt(world, simTime);
  const today = useMemo(() => weatherOn(world.seed, cal.day), [world.seed, cal.day]);
  const name = WEATHER_KINDS[today.kind].name;
  return (
    <button
      className={`world-chip weather-chip ${open ? 'is-open' : ''}`}
      onClick={onToggle}
      aria-expanded={open}
      aria-label={`${cal.dayOfMonth}. ${MONTHS[cal.month]}, ${SEASON_NAMES[cal.season]}, ${name}, ${temp(today.temp[1])} – Wetter und Saison anzeigen`}
      data-testid="weather-chip"
    >
      <Icon name={WEATHER_ICON[today.kind]} size={16} />
      <span>
        {dateLabel(cal.day)} · {temp(today.temp[1])}
      </span>
    </button>
  );
}

/** Collapsible weather & season overview: today, snow per zone, forecast, year, events. */
export function WeatherPanel({ onClose }: { onClose: () => void }) {
  const game = useAppStore((s) => s.game);
  const eco = useAppStore((s) => s.economy);
  const cal = calendarAt(game.world, game.simTime);
  const days = useMemo(() => forecast(game.world, game.simTime, game.upgrades), [game.world, game.upgrades, cal.day]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = days[0];
  const station = game.upgrades.weather_station;

  return (
    <div className="wx" role="dialog" aria-label="Wetter und Saison" data-testid="weather-panel">
      <header className="wx__head">
        <Icon name={WEATHER_ICON[today.kind]} size={28} className="wx__icon" />
        <div className="wx__title">
          <strong data-testid="weather-date">
            {cal.dayOfMonth}. {MONTHS[cal.month]} · Jahr {cal.year}
          </strong>
          <span data-testid="weather-today">
            {SEASON_NAMES[cal.season]} · {WEATHER_KINDS[today.kind].name}
          </span>
        </div>
        <button className="wx__close" onClick={onClose} aria-label="Wetter schliessen" data-testid="weather-close">
          <Icon name="close" size={18} />
        </button>
      </header>

      <section className="wx__facts">
        {SNOW_ZONES.map((z, i) => (
          <div key={z} className="wx__fact">
            <span>{SNOW_ZONE_NAMES[z]}</span>
            <strong>{temp(today.temp[i])}</strong>
          </div>
        ))}
        <div className="wx__fact">
          <span>Wind</span>
          <strong>{Math.round(today.wind)} km/h</strong>
        </div>
        <div className="wx__fact">
          <span>Lawinengefahr</span>
          <strong className={today.hazard >= 4 ? 'is-bad' : today.hazard >= 3 ? 'is-warn' : ''}>
            Stufe {today.hazard} · {HAZARD_TEXT[today.hazard]}
          </strong>
        </div>
      </section>

      <section className="wx__block">
        <h4>Schnee &amp; Betrieb</h4>
        {SNOW_ZONES.map((z, i) => {
          const depth = game.world.snow[i];
          const open = zoneOpen(depth);
          return (
            <div key={z} className="wx__zone" data-testid={`weather-zone-${z}`}>
              <span className="wx__zone-name">{SNOW_ZONE_NAMES[z]}</span>
              <span className="wx__bar" aria-hidden="true">
                <span style={{ width: `${Math.min(100, (depth / (SNOW.openFull * 2)) * 100)}%` }} />
              </span>
              <span className="wx__zone-cm">{Math.round(depth)} cm</span>
              <span className={`wx__zone-state ${open >= 1 ? 'is-good' : open > 0 ? 'is-warn' : 'is-off'}`}>{open >= 1 ? 'befahrbar' : open > 0 ? 'teilweise' : depth < 1 ? 'schneefrei' : 'zu wenig'}</span>
            </div>
          );
        })}
        <p className="wx__note">
          Pisten offen {formatPercent(eco.pisteAvailability)} · Lifte in Betrieb {formatPercent(eco.liftAvailability)}
          {eco.summerVisitors > 0 ? ` · Sommergäste ${Math.round(eco.summerVisitors).toLocaleString('de-CH')}/Std` : ''}
        </p>
      </section>

      <section className="wx__block">
        <h4>
          Prognose {days.length - 1} Tage
          <span className="wx__hint">{station > 0 ? `Wetterstation Stufe ${station}` : 'Wetterstation verlängert die Prognose'}</span>
        </h4>
        <div className="wx__forecast" data-testid="weather-forecast">
          {days.slice(1).map((d) => (
            <div key={d.day} className="wx__day" title={WEATHER_KINDS[d.kind].name}>
              <span className="wx__day-date">{dateLabel(d.day)}</span>
              <Icon name={WEATHER_ICON[d.kind]} size={20} />
              <span className="wx__day-temp">{temp(d.temp[1])}</span>
              <span className="wx__day-extra">{d.snowfall[1] >= 1 ? `+${Math.round(d.snowfall[1])} cm` : d.rain[1] >= 1 ? `${Math.round(d.rain[1])} mm` : d.wind >= 45 ? `${Math.round(d.wind)} km/h` : ' '}</span>
            </div>
          ))}
        </div>
        <p className="wx__note">Das Wetter ist fest vorausberechnet – die Prognose trifft genau so ein. Maximal {forecastDays({ ...game.upgrades, weather_station: 3 })} Tage mit voll ausgebauter Station.</p>
      </section>

      <YearBar dayOfYear={cal.dayOfYear} />

      <EventList game={game} />
    </div>
  );
}

function YearBar({ dayOfYear }: { dayOfYear: number }) {
  return (
    <section className="wx__block">
      <h4>Jahreslauf</h4>
      <div className="wx__year" data-testid="weather-year">
        {MONTHS_SHORT.map((m, i) => (
          <span key={m} className={`wx__month wx__month--${MONTH_SEASON[i]}`}>
            {m}
          </span>
        ))}
        <span className="wx__marker" style={{ left: `${(dayOfYear / 360) * 100}%` }} aria-hidden="true" />
      </div>
      <p className="wx__note">Wintersaison Dezember bis April · Sommerbetrieb Juni bis September · Ein Spieljahr dauert 42 Tage Echtzeit.</p>
    </section>
  );
}

function EventList({ game }: { game: GameState }) {
  const today = calendarAt(game.world, game.simTime).day;
  const choices = eventChoices(game);
  const planned = game.world.events.planned;
  return (
    <section className="wx__block">
      <h4>Veranstaltungen</h4>
      {planned.length > 0 ? (
        <ul className="wx__planned" data-testid="weather-planned">
          {planned.map((p) => (
            <li key={`${p.id}-${p.planDay}`}>
              <Icon name="event" size={16} />
              <span>{EVENTS[p.id].name}</span>
              <strong>{today >= p.openDay ? `läuft bis ${dateLabel(p.endDay - 1)}` : `ab ${dateLabel(p.openDay)}`}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="wx__events">
        {choices.map(({ id, block }) => {
          const def = EVENTS[id];
          return (
            <div key={id} className="wx__event" data-testid={`event-${id}`}>
              <div>
                <strong>{def.name}</strong>
                <span>
                  {def.months.map((m) => MONTHS_SHORT[m]).join(', ')} · {def.days} Tage · {formatCHF(def.cost)}
                </span>
              </div>
              <button
                className="btn btn--small"
                disabled={block !== null}
                onClick={() => gameController.planEvent(id)}
                data-testid={`plan-${id}`}
                aria-label={block ? `${def.name}: ${BLOCK_TEXT[block]}` : `${def.name} planen`}
              >
                {block ? BLOCK_TEXT[block] : 'Planen'}
              </button>
            </div>
          );
        })}
      </div>
      <p className="wx__note">Freiwillig: Anlässe bringen Gäste und Ansehen, verpasste Anlässe kosten nichts.</p>
    </section>
  );
}

/** Chip plus collapsible panel with their own open state (2D view). */
export function WeatherControl() {
  const [open, setOpen] = useState(false);
  return (
    <div className="weather-wrap">
      <WeatherChip open={open} onToggle={() => setOpen((o) => !o)} />
      {open ? <WeatherPanel onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/** 2D colours of the season: ground per zone (snow / meadow / autumn) and roofs. */
export function seasonColors(look: { snow: readonly number[]; autumn: number }): { valley: string; slope: string; summit: string; roof: string; piste: string; edge: string } {
  const meadow = look.autumn > 0.4 ? '#a68f52' : '#7f9f58';
  const covered = (cm: number) => cm >= 8;
  return {
    valley: covered(look.snow[0]) ? '#f3f6f9' : meadow,
    slope: covered(look.snow[1]) ? '#eef4fa' : look.autumn > 0.4 ? '#9b8a55' : '#86a663',
    summit: covered(look.snow[2]) ? '#c9d8e6' : '#9aa2a8',
    roof: covered(look.snow[0]) ? '#f4f8fc' : '#4d5047',
    piste: covered(look.snow[1]) ? '#ffffff' : look.autumn > 0.4 ? '#b3a06a' : '#a3c07f',
    edge: covered(look.snow[1]) ? '#dfeaf5' : look.autumn > 0.4 ? '#a08f5c' : '#93b070',
  };
}
