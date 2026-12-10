import { useEffect, useState, type ReactNode } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import type { FacilityId } from '../../game/facilities';
import { Icon } from '../components/Icon';

/** Tappable facility group – opens the same info sheet as in 3D. */
function Hit({ id, label, children }: { id: FacilityId; label: string; children: ReactNode }) {
  return (
    <g
      className="fallback-hit"
      role="button"
      tabIndex={0}
      aria-label={label}
      data-testid={`fallback-${id}`}
      onClick={() => gameController.selectFacility(id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') gameController.selectFacility(id);
      }}
    >
      {children}
    </g>
  );
}

/**
 * Lightweight 2D overview used when WebGL is unavailable, failed, or the
 * player disabled 3D. Reflects the same upgrade levels as the 3D world.
 */
/** Wide hit area along a thin line (lifts) so it can be tapped with a finger. */
function HitLine({ d }: { d: string }) {
  return <path d={d} stroke="rgba(0,0,0,0.001)" strokeWidth="34" fill="none" />;
}

function usePortrait(): boolean {
  const query = '(orientation: portrait)';
  const [portrait, setPortrait] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setPortrait(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return portrait;
}

export function FallbackView() {
  const portrait = usePortrait();
  const u = useAppStore((s) => s.game.upgrades);
  const eco = useAppStore((s) => s.economy);
  const renderError = useAppStore((s) => s.renderError);
  const render3d = useAppStore((s) => s.settings.render3d);
  const skiers = Math.min(14, Math.max(3, Math.round(eco.visitorsPerHour / 120)));
  const piste = 'M300 120 C 270 170, 330 200, 290 250 S 260 330, 330 380';
  const chairs = 8 + u.chairlift * 2;
  const bluePiste = 'M650 96 C 700 160, 620 200, 680 260 S 640 340, 560 380';
  const bars = 6 + u.lift_capacity;
  const cars = Math.min(24, Math.round((4 + u.parking * 3) * Math.min(1, eco.visitorsPerHour / eco.parkingCapacity + 0.2)));

  return (
    <div className="world world--2d" data-testid="world-2d">
      <svg viewBox={portrait ? '170 40 560 460' : '0 0 800 500'} preserveAspectRatio={portrait ? 'xMidYMid meet' : 'xMidYMid slice'} role="img" aria-label="Übersicht des Skigebiets">
        <rect width="800" height="500" fill="#bcd5ea" />
        <polygon points="0,260 120,120 210,200 330,60 470,190 560,110 700,210 800,150 800,500 0,500" fill="#9fb3c8" />
        <polygon points="0,320 160,190 300,95 420,170 520,140 680,260 800,240 800,500 0,500" fill="#eef4fa" />
        <polygon points="300,95 330,135 312,128 290,150 270,138" fill="#c9d8e6" />
        <rect y="400" width="800" height="100" fill="#f3f6f9" />
        {/* forest */}
        {Array.from({ length: 34 }, (_, i) => {
          const x = 30 + ((i * 97) % 740);
          const y = 300 + ((i * 53) % 90);
          if (x > 230 && x < 470) return null;
          return <polygon key={i} points={`${x},${y - 22} ${x - 9},${y} ${x + 9},${y}`} fill={i % 2 ? '#2d4b3c' : '#223a2f'} />;
        })}
        {/* beginner piste */}
        <Hit id="beginner_piste" label="Anfängerpiste">
          <path d={piste} stroke="#dfeaf5" strokeWidth="46" fill="none" strokeLinecap="round" />
          <path d={piste} stroke="#ffffff" strokeWidth="38" fill="none" strokeLinecap="round" strokeDasharray={u.piste_grooming > 0 ? '3 3' : undefined} />
          <path d={piste} stroke="#2f9e5b" strokeWidth="2" fill="none" strokeDasharray="2 18" transform="translate(-22 0)" />
        </Hit>
        {/* blue piste from the chairlift mountain station */}
        {u.blue_piste > 0 ? (
          <Hit id="blue_piste" label="Blaue Piste">
            <path d={bluePiste} stroke="#dfeaf5" strokeWidth="40" fill="none" strokeLinecap="round" />
            <path d={bluePiste} stroke="#ffffff" strokeWidth="32" fill="none" strokeLinecap="round" />
            <path d={bluePiste} stroke="#2f6fd6" strokeWidth="2.5" fill="none" strokeDasharray="2 16" transform="translate(-18 0)" />
          </Hit>
        ) : u.chairlift > 0 ? (
          <Hit id="blue_piste" label="Bauplatz blaue Piste">
            <path d={bluePiste} stroke="#d97a2b" strokeWidth="2" fill="none" strokeDasharray="4 14" />
          </Hit>
        ) : null}
        {/* chairlift */}
        <Hit id="chairlift" label={u.chairlift > 0 ? 'Sesselbahn' : 'Bauplatz Sesselbahn'}>
          <HitLine d="M560 392 L640 88" />
          {u.chairlift > 0 ? (
            <>
              <line x1="560" y1="392" x2="640" y2="88" stroke="#2b3138" strokeWidth="2.5" />
              {[0.25, 0.5, 0.75].map((t) => (
                <rect key={t} x={560 + 80 * t - 2.5} y={392 - 304 * t} width="5" height="34" fill="#56606c" />
              ))}
              <rect x="540" y="384" width="44" height="22" fill="#3c4652" />
              <rect x="622" y="74" width="40" height="18" fill="#3c4652" />
              {Array.from({ length: chairs }, (_, i) => (
                <rect key={i} x="-5" y="0" width="10" height="7" fill="#1d2f4f">
                  <animateMotion dur={`${Math.max(9, 18 - u.chairlift)}s`} repeatCount="indefinite" begin={`-${(i / chairs) * 18}s`} path="M560 398 L640 94" />
                </rect>
              ))}
            </>
          ) : (
            <path d="M560 392 L640 88" stroke="#d97a2b" strokeWidth="2" strokeDasharray="5 12" />
          )}
        </Hit>
        {/* t-bar lift */}
        <Hit id="tbar" label="Schlepplift">
          <HitLine d="M420 392 L395 110" />
          <line x1="420" y1="392" x2="395" y2="110" stroke="#2b3138" strokeWidth="2" />
          {[0.2, 0.4, 0.6, 0.8].map((t) => (
            <line key={t} x1={420 - 25 * t} y1={392 - 282 * t} x2={420 - 25 * t} y2={392 - 282 * t + 22} stroke="#56606c" strokeWidth="3" />
          ))}
          {Array.from({ length: bars }, (_, i) => (
            <circle key={i} r="3" fill="#d6ae5b">
              <animateMotion dur={`${Math.max(6, 16 - u.lift_capacity)}s`} repeatCount="indefinite" begin={`-${(i / bars) * 16}s`} path="M420 392 L395 110" />
            </circle>
          ))}
        </Hit>
        {/* skiers */}
        {Array.from({ length: skiers }, (_, i) => (
          <circle key={i} r="4" fill={['#d93a32', '#2f6fd6', '#f2b234', '#2aa38a'][i % 4]}>
            <animateMotion dur="9s" repeatCount="indefinite" begin={`-${(i / skiers) * 9}s`} path={piste} />
          </circle>
        ))}
        {/* snow cannons */}
        <Hit id="snowmaking" label="Beschneiung">
          {Array.from({ length: Math.min(8, u.snowmaking) }, (_, i) => (
            <g key={i} transform={`translate(${255 + (i % 2) * 85} ${150 + i * 28})`}>
              <rect x="-2" y="0" width="4" height="14" fill="#8e99a6" />
              <circle cx="0" cy="0" r="5" fill="#f2b234" />
            </g>
          ))}
        </Hit>
        {/* talstation */}
        <Hit id="talstation" label="Talstation">
          <g transform="translate(330 395)">
            <rect x="-50" y="0" width="100" height="40" fill="#7a4c2a" />
            <rect x="-54" y="34" width="108" height="10" fill="#8d9198" />
            <polygon points="-62,2 0,-30 62,2" fill="#f4f8fc" stroke="#3a2c25" strokeWidth="3" />
            {[-32, -10, 12, 34].map((x) => (
              <rect key={x} x={x - 6} y="12" width="12" height="12" fill="#ffc96b" />
            ))}
          </g>
        </Hit>
        {/* ticket office */}
        <Hit id="ticket_office" label="Ticketkasse">
          <g transform="translate(410 405)">
            <rect x="-14" y="0" width={u.ticket_office >= 3 ? 40 : 28} height="22" fill="#a26c3d" />
            <polygon points={`-18,2 ${u.ticket_office >= 3 ? 12 : 6},-12 ${u.ticket_office >= 3 ? 42 : 30},2`} fill="#f4f8fc" />
          </g>
        </Hit>
        {/* kiosk */}
        {u.kiosk > 0 ? (
          <Hit id="kiosk" label="Kiosk">
            <g transform="translate(200 410)">
              <rect x="-18" y="0" width="36" height="22" fill="#7a4c2a" />
              {Array.from({ length: Math.min(4, u.kiosk) }, (_, i) => (
                <polygon key={i} points={`${-50 - i * 22},8 ${-40 - i * 22},-4 ${-30 - i * 22},8`} fill={i % 2 ? '#c8352e' : '#f4f8fc'} />
              ))}
            </g>
          </Hit>
        ) : null}
        {/* flags */}
        <Hit id="marketing" label="Marketing">
          {Array.from({ length: Math.min(8, u.marketing > 0 ? u.marketing + 1 : 0) }, (_, i) => (
            <g key={i} transform={`translate(${470 + i * 14} 400)`}>
              <line x1="0" y1="0" x2="0" y2="-34" stroke="#8e99a6" strokeWidth="2" />
              <rect x="0" y="-34" width="10" height="7" fill={['#13294b', '#d6ae5b', '#9fd6f5'][i % 3]} />
            </g>
          ))}
        </Hit>
        {/* parking */}
        <Hit id="parking" label="Parkplatz">
          <rect x="580" y="430" width={120 + u.parking * 8} height="50" fill="#8f979f" />
          {Array.from({ length: cars }, (_, i) => (
            <rect
              key={i}
              x={586 + (i % 12) * 10 + Math.floor(i / 12) * 2}
              y={436 + Math.floor(i / 12) * 20}
              width="7"
              height="12"
              fill={['#c8352e', '#e8e8ea', '#1d2f4f', '#4c5a6b'][i % 4]}
            />
          ))}
        </Hit>
      </svg>
      <div className="world__notice">
        <Icon name="info" size={16} />
        <span>{renderError ?? 'Vereinfachte 2D-Ansicht aktiv.'}</span>
        {render3d ? (
          <button className="status__action" onClick={() => gameController.retry3d()}>
            3D erneut versuchen
          </button>
        ) : (
          <button className="status__action" onClick={() => gameController.updateSettings({ render3d: true })}>
            3D aktivieren
          </button>
        )}
      </div>
    </div>
  );
}
