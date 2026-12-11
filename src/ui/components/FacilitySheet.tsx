import { useEffect, useMemo, useState } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import { UPGRADES } from '../../game/config/upgrades';
import { facilityReport, type FacilityId } from '../../game/facilities';
import { formatCHF, formatDuration, formatNumber, formatPercent, formatSignedCHF } from '../../game/format';
import type { Economy, LiftId, PisteId } from '../../game/types';
import { projectViews } from '../../game/construction';
import { previewUpgrade, siteStatus } from '../../game/upgrades';
import { requirementText } from '../explain';
import { PRIMARY } from '../metrics';
import { Icon } from './Icon';
import { ProjectProgress, SITE_STATUS_LABEL } from './UpgradeCard';

/** Guard against the tap that opened the sheet also hitting its buy button. */
const ARM_DELAY_MS = 450;

const ICONS: Record<FacilityId, string> = {
  talstation: 'mountain',
  tbar: 'lift',
  chairlift: 'chairlift',
  beginner_piste: 'piste',
  blue_piste: 'piste',
  grooming: 'groomer',
  snowmaking: 'snowcannon',
  ticket_office: 'ticket',
  kiosk: 'kiosk',
  marketing: 'marketing',
  parking: 'parking',
  larch_lift: 'chairlift',
  larch_piste: 'piste',
  express_lift: 'chairlift',
  red_piste: 'piste',
  gondola: 'gondola',
  black_piste: 'piste',
  restaurant: 'restaurant',
  mountain_hut: 'restaurant',
  panorama_restaurant: 'restaurant',
  guesthouse: 'hotel',
  hotel: 'hotel',
  rental: 'rental',
  ski_school: 'school',
  souvenir_shop: 'shop',
  workshop: 'workshop',
  vehicle_hall: 'garage',
  parking_garage: 'parking',
  hiking_trails: 'trail',
  bike_trails: 'bike',
  bike_rental: 'bike',
  viewing_platform: 'viewpoint',
  summer_toboggan: 'toboggan',
  weather_station: 'weather',
  water_reservoir: 'reservoir',
  wind_protection: 'wind',
  avalanche_protection: 'avalanche',
  rescue_station: 'rescue',
};

const LIFT_OF: Partial<Record<FacilityId, LiftId>> = { larch_lift: 'larch', express_lift: 'express', gondola: 'gondola' };
const PISTE_OF: Partial<Record<FacilityId, PisteId>> = { larch_piste: 'larch_blue', red_piste: 'red', black_piste: 'black' };

/** What the facility "does" for the resort – one headline figure. */
function capacityLine(id: FacilityId, eco: Economy, built: boolean): { label: string; value: string } {
  const lift = (lid: string) => eco.lifts.find((l) => l.id === lid)?.capacity ?? 0;
  switch (id) {
    case 'talstation':
      return { label: 'Gäste / Std', value: `${formatNumber(eco.visitorsPerHour)} von ${formatNumber(eco.capacity)}` };
    case 'tbar':
      return { label: 'Förderleistung', value: `${formatNumber(lift('tbar'))} P./Std` };
    case 'chairlift':
      return { label: 'Förderleistung', value: built ? `${formatNumber(lift('chairlift'))} P./Std` : 'noch nicht gebaut' };
    case 'beginner_piste':
    case 'blue_piste':
      return { label: 'Pisten-Auslastung', value: built ? `${formatPercent(eco.pisteLoad)} · Schnee ${formatPercent(eco.snowQuality)}` : 'noch nicht gebaut' };
    case 'grooming':
      return { label: 'Zufriedenheit', value: formatPercent(eco.satisfaction) };
    case 'snowmaking':
      return { label: 'Schneehöhe (Ziel)', value: `${Math.round(eco.snowTarget)} cm` };
    case 'ticket_office':
      return { label: 'Tageskarte', value: formatCHF(eco.ticketPrice) };
    case 'kiosk':
      return { label: 'Kiosk pro Gast', value: built ? formatCHF(eco.kioskSpend) : 'noch nicht gebaut' };
    case 'marketing':
      return { label: 'Nachfrage', value: `${formatNumber(eco.demand)} /Std` };
    case 'parking':
    case 'parking_garage':
      return { label: 'Belegung', value: `${formatNumber(eco.carGuestsPerHour)} von ${formatNumber(eco.parkingCapacity)} Autogästen/Std` };
    case 'workshop':
      return { label: 'Wartung & Strom', value: built ? `${formatCHF(eco.costs.find((c) => c.id === 'maintenance')!.perHour)} /Std Wartung` : 'noch nicht gebaut' };
    case 'vehicle_hall':
      return { label: 'Fahrzeuge', value: `${formatNumber(eco.fleet.vehicles)} von ${formatNumber(eco.fleet.slots)} Plätzen` };
  }
  const liftId = LIFT_OF[id];
  if (liftId) {
    const l = eco.lifts.find((x) => x.id === liftId);
    if (!l) return { label: 'Förderleistung', value: 'noch nicht gebaut' };
    return l.connected
      ? { label: 'Befördert', value: `${formatNumber(l.usage)} von ${formatNumber(l.capacity)} P./Std` }
      : { label: 'Förderleistung', value: `${formatNumber(l.builtCapacity)} P./Std – wartet auf Piste` };
  }
  const pisteId = PISTE_OF[id];
  if (pisteId) {
    const p = eco.pisteList.find((x) => x.id === pisteId);
    return { label: 'Pistenkapazität', value: p ? `${formatNumber(p.capacity)} Gäste/Std` : 'noch nicht gebaut' };
  }
  const b = eco.buildings.find((x) => x.id === id);
  if (!b) return { label: 'Kapazität', value: 'noch nicht gebaut' };
  return { label: 'Gäste / Std', value: `${formatNumber(b.served)} von ${formatNumber(b.capacity)} (Nachfrage ${formatNumber(b.demand)})` };
}

/** Bottom sheet with details for a tapped facility – linked to the build menu. */
export function FacilitySheet() {
  const id = useAppStore((s) => s.selectedFacility);
  if (!id) return null;
  return <Sheet key={id} id={id} />;
}

function Sheet({ id }: { id: FacilityId }) {
  const game = useAppStore((s) => s.game);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setArmed(true), ARM_DELAY_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') gameController.selectFacility(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const report = useMemo(() => facilityReport(game, id), [game, id]);
  const upgradeId = report.def.upgrade;
  const info = report.upgrade;
  const preview = useMemo(() => (upgradeId && info && info.status !== 'max_level' && info.status !== 'locked' ? previewUpgrade(game, upgradeId) : null), [game, upgradeId, info]);
  const def = upgradeId ? UPGRADES[upgradeId] : null;
  const cap = capacityLine(id, report.economy, report.built);
  const affordable = info?.status === 'available';
  const isNew = def?.kind === 'facility' && (info?.level ?? 0) === 0;
  const isFacility = def?.kind === 'facility';
  const site = upgradeId && isFacility ? siteStatus(game, upgradeId) : null;
  const view = useMemo(() => (upgradeId ? (projectViews(game).find((v) => v.project.id === upgradeId) ?? null) : null), [game, upgradeId]);
  const gain = preview ? preview.steadyAfter.netPerHour - preview.steadyBefore.netPerHour : 0;
  const shared = id === 'grooming' || id === 'beginner_piste';

  return (
    <section className="sheet" role="dialog" aria-label={report.def.name} data-testid="facility-sheet" data-facility={id}>
      <div className="sheet__head">
        <div className="card__icon">
          <Icon name={ICONS[id]} size={24} />
        </div>
        <div className="sheet__title">
          <h2>{report.def.name}</h2>
          <span>
            {report.def.type}
            {info ? ` · Stufe ${info.level}/${info.maxLevel}` : ''}
            {site ? (
              <>
                {' · '}
                <strong className={`sheet__site sheet__site--${site}`} data-testid="sheet-site">
                  {SITE_STATUS_LABEL[site]}
                </strong>
              </>
            ) : null}
          </span>
        </div>
        <button className="icon-btn" onClick={() => gameController.selectFacility(null)} aria-label="Schliessen" data-testid="sheet-close">
          <Icon name="close" size={20} />
        </button>
      </div>

      <dl className="sheet__stats">
        <div>
          <dt>{cap.label}</dt>
          <dd data-testid="sheet-capacity">{cap.value}</dd>
        </div>
        <div>
          <dt>{id === 'talstation' ? 'Betriebskosten gesamt' : 'Betriebskosten'}</dt>
          <dd className="is-cost">{report.built || id === 'talstation' ? `${formatCHF(report.upkeepPerHour)} /Std` : '–'}</dd>
        </div>
        <div>
          <dt>{id === 'talstation' ? 'Gewinn gesamt' : 'Nutzen'}</dt>
          <dd className={report.contributionPerHour >= 0 ? 'is-good' : 'is-bad'}>
            {report.built && (id === 'talstation' || (info?.level ?? 0) > 0) ? `${formatSignedCHF(report.contributionPerHour)} /Std` : '–'}
          </dd>
        </div>
      </dl>

      {id === 'talstation' ? (
        <p className="sheet__note">Die Talstation ist das Herz des Skigebiets. Hier laufen alle Anlagen zusammen – ausgebaut wird über die einzelnen Anlagen.</p>
      ) : null}
      {shared ? <p className="sheet__note">Piste und Pistenfahrzeuge werden gemeinsam über die Pistenpräparation ausgebaut.</p> : null}

      {info && def && info.status === 'locked' && info.unmet.length > 0 ? (
        <p className="card__locked">
          <Icon name="lock" size={14} /> Freischaltung: {requirementText(info)}
        </p>
      ) : null}

      {isNew && info && info.status !== 'locked' && !view ? (
        <p className="sheet__note" data-testid="sheet-plot">
          Freier Bauplatz. Bauzeit ca. {formatDuration(info.buildSeconds)} – Einnahmen und Betriebskosten beginnen erst mit der Fertigstellung.
        </p>
      ) : null}

      {preview && upgradeId ? (
        <dl className="card__effects">
          <div>
            <dt>{isNew ? `${PRIMARY[upgradeId].label} nach dem Bau` : PRIMARY[upgradeId].label}</dt>
            <dd>
              {PRIMARY[upgradeId].format(preview.before)} <span className="arrow">→</span> <strong>{PRIMARY[upgradeId].format(preview.after)}</strong>
            </dd>
          </div>
          <div>
            <dt>Zusätzliche Betriebskosten</dt>
            <dd className="is-cost">{formatSignedCHF(preview.after.costsPerHour - preview.before.costsPerHour)} /Std</dd>
          </div>
          <div className="card__gain">
            <dt>Gewinn langfristig</dt>
            <dd className={gain >= 0 ? 'is-good' : 'is-bad'}>{formatSignedCHF(gain)} /Std</dd>
          </div>
        </dl>
      ) : null}

      {view ? <ProjectProgress view={view} testId="sheet-project" /> : null}

      <div className="sheet__actions">
        {info && upgradeId && !view ? (
          info.status === 'max_level' ? (
            <p className="card__maxed">
              <Icon name="check" size={16} /> Maximal ausgebaut
            </p>
          ) : (
            <button
              className={`btn btn--buy ${affordable ? 'btn--gold' : ''}`}
              disabled={!affordable || !armed}
              onClick={() => {
                if (armed) gameController.buyUpgrade(upgradeId);
              }}
              data-testid="sheet-buy"
              style={{ ['--progress' as string]: `${Math.round(Math.max(0, Math.min(1, game.money / (info.cost ?? 1))) * 100)}%` }}
            >
              <span className="btn__fill" aria-hidden="true" />
              <span className="btn__label">
                {info.status === 'locked' ? (
                  <>Gesperrt · {formatCHF(info.cost ?? 0)}</>
                ) : info.status === 'queue_full' ? (
                  <>Bauliste voll · {formatCHF(info.cost ?? 0)}</>
                ) : info.status === 'no_slot' ? (
                  <>Kein Fahrzeugplatz · {formatCHF(info.cost ?? 0)}</>
                ) : affordable ? (
                  <>
                    <Icon name={isNew ? 'build' : 'up'} size={16} /> {isNew ? 'Bauen' : 'Ausbauen'} · {formatCHF(info.cost ?? 0)}
                    {info.buildSeconds > 0 ? <span className="btn__sub"> · {formatDuration(info.buildSeconds)}</span> : null}
                  </>
                ) : (
                  <>
                    Fehlen {formatCHF(info.missingMoney)} · {formatCHF(info.cost ?? 0)}
                  </>
                )}
              </span>
            </button>
          )
        ) : null}
        <button
          className="btn btn--ghost"
          onClick={() => {
            gameController.selectFacility(null);
            if (isFacility) useAppStore.setState({ constructTab: view ? 'projects' : 'sites', constructGroup: 'all' });
            gameController.setPanel(id === 'talstation' ? 'finance' : isFacility ? 'construct' : 'build');
          }}
          data-testid="sheet-menu"
        >
          {id === 'talstation' ? 'Finanzen öffnen' : isFacility ? (view ? 'Zu den Bauprojekten' : 'Im Bau-Menü') : 'Im Ausbau-Menü'}
        </button>
      </div>
    </section>
  );
}
