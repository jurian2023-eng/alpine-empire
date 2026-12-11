import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { gameController } from "../../app/gameController";
import { useAppStore } from "../../app/store";
import { projectSnapshots } from "../../game/construction";
import type { FacilityId } from "../../game/facilities";
import type { UpgradeId } from "../../game/types";
import { unlockedSites } from "../../game/upgrades";
import { Icon } from "../components/Icon";
import { seasonColors, WeatherControl } from "../components/WeatherPanel";
import { WINTER_LOOK, worldLook } from "../../game/world";

/** Season colours of the 2D map: roofs and pistes (snow in winter, bare in summer). */
const Season2D = createContext({ roof: "#f4f8fc", piste: "#ffffff", edge: "#dfeaf5" });

/** State of a Phase 04 facility in the 2D map. */
type SiteState = { level: number; progress: number | null; unlocked: boolean };

/** Construction scaffold with a progress bar (2D). */
function Works({
  x,
  y,
  w,
  h,
  progress,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  progress: number;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="none"
        stroke="#e8742c"
        strokeWidth="1.5"
        strokeDasharray="3 2"
      />
      <rect
        x={x}
        y={y + h * (1 - progress)}
        width={w}
        height={h * progress}
        fill="#a9b0b8"
      />
      <line
        x1={x + w + 4}
        y1={y + h}
        x2={x + w + 4}
        y2={y - 14}
        stroke="#d6ae5b"
        strokeWidth="2"
      />
      <line
        x1={x + w - 10}
        y1={y - 14}
        x2={x + w + 16}
        y2={y - 14}
        stroke="#d6ae5b"
        strokeWidth="2"
      />
    </g>
  );
}

/** Building icon with plot / construction / finished states. */
function Site2D({
  id,
  label,
  x,
  y,
  w,
  h,
  color,
  s,
  flat = false,
}: {
  id: FacilityId;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  s: SiteState;
  /** Open-air facility (pond, barriers, trails): no roof and windows. */
  flat?: boolean;
}) {
  const { roof } = useContext(Season2D);
  return (
    <Hit id={id} label={s.level > 0 ? label : `Bauplatz ${label}`}>
      <rect
        x={x - 4}
        y={y - 16}
        width={w + 8}
        height={h + 20}
        fill="rgba(0,0,0,0.001)"
      />
      {s.level > 0 && flat ? (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={color} />
          {s.progress !== null ? (
            <Works x={x + w + 2} y={y} w={6} h={h} progress={s.progress} />
          ) : null}
        </g>
      ) : s.level > 0 ? (
        <g>
          <rect x={x} y={y} width={w} height={h} fill={color} />
          <polygon
            points={`${x - 3},${y + 1} ${x + w / 2},${y - Math.min(12, h * 0.6)} ${x + w + 3},${y + 1}`}
            fill={roof}
            stroke="#3a2c25"
            strokeWidth="1.5"
          />
          {Array.from({ length: Math.max(1, Math.floor(w / 9)) }, (_, i) => (
            <rect
              key={i}
              x={x + 3 + i * 9}
              y={y + h * 0.35}
              width="5"
              height="5"
              fill="#ffc96b"
            />
          ))}
          {s.progress !== null ? (
            <Works x={x + w + 2} y={y} w={6} h={h} progress={s.progress} />
          ) : null}
        </g>
      ) : s.progress !== null ? (
        <Works x={x} y={y} w={w} h={h} progress={s.progress} />
      ) : (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill="none"
          stroke={s.unlocked ? "#e8742c" : "#9aa5b1"}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
      )}
    </Hit>
  );
}

/** Rope lift: line, towers, stations and moving carriers; dashed survey line before it is built. */
function Lift2D({
  id,
  label,
  from,
  to,
  s,
  carrier,
  gondola,
}: {
  id: FacilityId;
  label: string;
  from: [number, number];
  to: [number, number];
  s: SiteState;
  carrier: string;
  gondola?: boolean;
}) {
  const d = `M${from[0]} ${from[1]} L${to[0]} ${to[1]}`;
  const count = 6 + s.level * 2;
  return (
    <Hit id={id} label={s.level > 0 ? label : `Bauplatz ${label}`}>
      <HitLine d={d} />
      {s.level > 0 ? (
        <>
          <path d={d} stroke="#2b3138" strokeWidth="2.5" />
          {[0.25, 0.5, 0.75].map((t) => (
            <rect
              key={t}
              x={from[0] + (to[0] - from[0]) * t - 2.5}
              y={from[1] + (to[1] - from[1]) * t}
              width="5"
              height={gondola ? 40 : 32}
              fill="#56606c"
            />
          ))}
          <rect
            x={from[0] - 18}
            y={from[1] - 8}
            width="36"
            height="18"
            fill="#3c4652"
          />
          <rect
            x={to[0] - 16}
            y={to[1] - 14}
            width="32"
            height="16"
            fill="#3c4652"
          />
          {Array.from({ length: count }, (_, i) => (
            <rect
              key={i}
              x="-5"
              y="0"
              width={gondola ? 9 : 10}
              height={gondola ? 10 : 7}
              fill={carrier}
            >
              <animateMotion
                dur={`${Math.max(9, 18 - s.level)}s`}
                repeatCount="indefinite"
                begin={`-${(i / count) * 18}s`}
                path={`M${from[0]} ${from[1] + 6} L${to[0]} ${to[1] + 6}`}
              />
            </rect>
          ))}
          {s.progress !== null ? (
            <Works
              x={from[0] + 20}
              y={from[1] - 12}
              w={10}
              h={14}
              progress={s.progress}
            />
          ) : null}
        </>
      ) : s.progress !== null ? (
        <>
          <path d={d} stroke="#d97a2b" strokeWidth="2" strokeDasharray="5 12" />
          <Works
            x={from[0] - 14}
            y={from[1] - 10}
            w={24}
            h={16}
            progress={s.progress}
          />
        </>
      ) : (
        <path
          d={d}
          stroke={s.unlocked ? "#d97a2b" : "#9aa5b1"}
          strokeWidth="2"
          strokeDasharray="5 12"
        />
      )}
    </Hit>
  );
}

function Piste2D({
  id,
  label,
  d,
  marker,
  s,
}: {
  id: FacilityId;
  label: string;
  d: string;
  marker: string;
  s: SiteState;
}) {
  const colors = useContext(Season2D);
  if (s.level <= 0 && s.progress === null && !s.unlocked) return null;
  return (
    <Hit id={id} label={s.level > 0 ? label : `Bauplatz ${label}`}>
      {s.level > 0 ? (
        <>
          <path
            d={d}
            stroke={colors.edge}
            strokeWidth="36"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d={d}
            stroke={colors.piste}
            strokeWidth="28"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d={d}
            stroke={marker}
            strokeWidth="2.5"
            fill="none"
            strokeDasharray="2 16"
            transform="translate(-16 0)"
          />
        </>
      ) : (
        <path
          d={d}
          stroke={s.progress !== null ? "#e8742c" : "#d97a2b"}
          strokeWidth={s.progress !== null ? 4 : 2}
          fill="none"
          strokeDasharray="4 14"
        />
      )}
    </Hit>
  );
}

/** Tappable facility group – opens the same info sheet as in 3D. */
function Hit({
  id,
  label,
  children,
}: {
  id: FacilityId;
  label: string;
  children: ReactNode;
}) {
  return (
    <g
      className="fallback-hit"
      role="button"
      tabIndex={0}
      aria-label={label}
      data-testid={`fallback-${id}`}
      onClick={() => gameController.selectFacility(id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ")
          gameController.selectFacility(id);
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
  const query = "(orientation: portrait)";
  const [portrait, setPortrait] = useState(
    () => window.matchMedia?.(query).matches ?? false,
  );
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setPortrait(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return portrait;
}

export function FallbackView() {
  const portrait = usePortrait();
  const scroller = useRef<HTMLDivElement>(null);
  // Portrait: the map is wider than the screen and scrolls sideways; it opens
  // centred on the village (x ≈ 450 of 800), like the 3D camera.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !portrait) return;
    el.scrollLeft = Math.max(
      0,
      el.scrollWidth * (450 / 800) - el.clientWidth / 2,
    );
  }, [portrait]);
  const u = useAppStore((s) => s.game.upgrades);
  const eco = useAppStore((s) => s.economy);
  const renderError = useAppStore((s) => s.renderError);
  const render3d = useAppStore((s) => s.settings.render3d);
  const skiers = Math.min(
    14,
    Math.max(3, Math.round(eco.visitorsPerHour / 120)),
  );
  const piste = "M300 120 C 270 170, 330 200, 290 250 S 260 330, 330 380";
  const chairs = 8 + u.chairlift * 2;
  const bluePiste = "M650 96 C 700 160, 620 200, 680 260 S 640 340, 560 380";
  const bars = 6 + u.lift_capacity;
  const cars = Math.min(
    24,
    Math.round(
      (4 + u.parking * 3) *
        Math.min(1, eco.visitorsPerHour / eco.parkingCapacity + 0.2),
    ),
  );
  const game = useAppStore((s) => s.game);
  const seasonLook = useAppStore((s) => s.settings.seasonLook);
  const look = seasonLook === "winter" ? WINTER_LOOK : worldLook(game);
  const colors = seasonColors(look);
  const site = useMemo(() => {
    const projects = projectSnapshots(game);
    const unlocked = unlockedSites(game);
    return (id: UpgradeId): SiteState => {
      const p = projects.find((x) => x.id === id);
      return {
        level: game.upgrades[id],
        progress: p ? (p.active ? p.progress : 0) : null,
        unlocked: !!unlocked[id],
      };
    };
  }, [game]);

  return (
    <div
      className={`world world--2d ${portrait ? "is-portrait" : ""}`}
      data-testid="world-2d"
    >
      <div
        className="world2d__scroll"
        ref={scroller}
        data-testid="world-2d-scroll"
      >
        <svg
          viewBox={portrait ? "0 40 800 460" : "0 0 800 500"}
          preserveAspectRatio={portrait ? "xMidYMid meet" : "xMidYMid slice"}
          role="img"
          aria-label="Übersicht des Skigebiets"
        >
          <Season2D.Provider value={colors}>
          <rect width="800" height="500" fill="#bcd5ea" />
          <polygon
            points="0,260 120,120 210,200 330,60 470,190 560,110 700,210 800,150 800,500 0,500"
            fill="#9fb3c8"
          />
          <polygon
            points="0,320 160,190 300,95 420,170 520,140 680,260 800,240 800,500 0,500"
            fill={colors.slope}
            data-testid="world-2d-slope"
          />
          <polygon
            points="300,95 330,135 312,128 290,150 270,138"
            fill={colors.summit}
          />
          <rect y="400" width="800" height="100" fill={colors.valley} />
          {/* forest */}
          {Array.from({ length: 34 }, (_, i) => {
            const x = 30 + ((i * 97) % 740);
            const y = 300 + ((i * 53) % 90);
            if (x > 230 && x < 470) return null;
            return (
              <polygon
                key={i}
                points={`${x},${y - 22} ${x - 9},${y} ${x + 9},${y}`}
                fill={i % 2 ? "#2d4b3c" : "#223a2f"}
              />
            );
          })}
          {/* beginner piste */}
          <Hit id="beginner_piste" label="Anfängerpiste">
            <path
              d={piste}
              stroke={colors.edge}
              strokeWidth="46"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d={piste}
              stroke={colors.piste}
              strokeWidth="38"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={u.piste_grooming > 0 ? "3 3" : undefined}
            />
            <path
              d={piste}
              stroke="#2f9e5b"
              strokeWidth="2"
              fill="none"
              strokeDasharray="2 18"
              transform="translate(-22 0)"
            />
          </Hit>
          {/* Phase 04: Gletscherhorn (gondola + black), Arvenhorn (6er + red), Lärchenhang (4er + blue) */}
          <Piste2D
            id="black_piste"
            label="Schwarze Piste"
            d="M92 150 C 50 210, 110 250, 62 310 S 100 370, 128 392"
            marker="#1b1f24"
            s={site("black_piste")}
          />
          <Piste2D
            id="red_piste"
            label="Rote Piste"
            d="M236 116 C 190 170, 230 220, 190 280 S 210 350, 228 392"
            marker="#d23a2e"
            s={site("red_piste")}
          />
          <Piste2D
            id="larch_piste"
            label="Blaue Piste Lärchenhang"
            d="M752 150 C 790 205, 722 250, 770 300 S 730 360, 742 392"
            marker="#2f6fd6"
            s={site("larch_piste")}
          />
          <Lift2D
            id="gondola"
            label="Gondelbahn"
            from={[150, 378]}
            to={[104, 142]}
            s={site("gondola")}
            carrier="#c8352e"
            gondola
          />
          <Lift2D
            id="express_lift"
            label="6er-Sesselbahn"
            from={[252, 392]}
            to={[246, 112]}
            s={site("express_lift")}
            carrier="#e8742c"
          />
          <Lift2D
            id="larch_lift"
            label="Sesselbahn Lärchenhang"
            from={[770, 392]}
            to={[780, 150]}
            s={site("larch_lift")}
            carrier="#2f5d46"
          />
          {/* blue piste from the chairlift mountain station */}
          {u.blue_piste > 0 ? (
            <Hit id="blue_piste" label="Blaue Piste">
              <path
                d={bluePiste}
                stroke={colors.edge}
                strokeWidth="40"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d={bluePiste}
                stroke={colors.piste}
                strokeWidth="32"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d={bluePiste}
                stroke="#2f6fd6"
                strokeWidth="2.5"
                fill="none"
                strokeDasharray="2 16"
                transform="translate(-18 0)"
              />
            </Hit>
          ) : u.chairlift > 0 || site("blue_piste").progress !== null ? (
            <Hit id="blue_piste" label="Bauplatz blaue Piste">
              <path
                d={bluePiste}
                stroke={
                  site("blue_piste").progress !== null ? "#e8742c" : "#d97a2b"
                }
                strokeWidth={site("blue_piste").progress !== null ? 4 : 2}
                fill="none"
                strokeDasharray="4 14"
              />
            </Hit>
          ) : null}
          {/* chairlift */}
          <Hit
            id="chairlift"
            label={u.chairlift > 0 ? "Sesselbahn" : "Bauplatz Sesselbahn"}
          >
            <HitLine d="M560 392 L640 88" />
            {u.chairlift > 0 ? (
              <>
                <line
                  x1="560"
                  y1="392"
                  x2="640"
                  y2="88"
                  stroke="#2b3138"
                  strokeWidth="2.5"
                />
                {[0.25, 0.5, 0.75].map((t) => (
                  <rect
                    key={t}
                    x={560 + 80 * t - 2.5}
                    y={392 - 304 * t}
                    width="5"
                    height="34"
                    fill="#56606c"
                  />
                ))}
                <rect x="540" y="384" width="44" height="22" fill="#3c4652" />
                <rect x="622" y="74" width="40" height="18" fill="#3c4652" />
                {Array.from({ length: chairs }, (_, i) => (
                  <rect
                    key={i}
                    x="-5"
                    y="0"
                    width="10"
                    height="7"
                    fill="#1d2f4f"
                  >
                    <animateMotion
                      dur={`${Math.max(9, 18 - u.chairlift)}s`}
                      repeatCount="indefinite"
                      begin={`-${(i / chairs) * 18}s`}
                      path="M560 398 L640 94"
                    />
                  </rect>
                ))}
              </>
            ) : (
              <>
                <path
                  d="M560 392 L640 88"
                  stroke="#d97a2b"
                  strokeWidth="2"
                  strokeDasharray="5 12"
                />
                {site("chairlift").progress !== null ? (
                  <Works
                    x={546}
                    y={380}
                    w={26}
                    h={16}
                    progress={site("chairlift").progress ?? 0}
                  />
                ) : null}
              </>
            )}
          </Hit>
          {/* t-bar lift */}
          <Hit id="tbar" label="Schlepplift">
            <HitLine d="M420 392 L395 110" />
            <line
              x1="420"
              y1="392"
              x2="395"
              y2="110"
              stroke="#2b3138"
              strokeWidth="2"
            />
            {[0.2, 0.4, 0.6, 0.8].map((t) => (
              <line
                key={t}
                x1={420 - 25 * t}
                y1={392 - 282 * t}
                x2={420 - 25 * t}
                y2={392 - 282 * t + 22}
                stroke="#56606c"
                strokeWidth="3"
              />
            ))}
            {Array.from({ length: bars }, (_, i) => (
              <circle key={i} r="3" fill="#d6ae5b">
                <animateMotion
                  dur={`${Math.max(6, 16 - u.lift_capacity)}s`}
                  repeatCount="indefinite"
                  begin={`-${(i / bars) * 16}s`}
                  path="M420 392 L395 110"
                />
              </circle>
            ))}
          </Hit>
          {/* skiers */}
          {Array.from({ length: skiers }, (_, i) => (
            <circle
              key={i}
              r="4"
              fill={["#d93a32", "#2f6fd6", "#f2b234", "#2aa38a"][i % 4]}
            >
              <animateMotion
                dur="9s"
                repeatCount="indefinite"
                begin={`-${(i / skiers) * 9}s`}
                path={piste}
              />
            </circle>
          ))}
          {/* snow cannons */}
          <Hit id="snowmaking" label="Beschneiung">
            {Array.from({ length: Math.min(8, u.snowmaking) }, (_, i) => (
              <g
                key={i}
                transform={`translate(${255 + (i % 2) * 85} ${150 + i * 28})`}
              >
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
              <polygon
                points="-62,2 0,-30 62,2"
                fill={colors.roof}
                stroke="#3a2c25"
                strokeWidth="3"
              />
              {[-32, -10, 12, 34].map((x) => (
                <rect
                  key={x}
                  x={x - 6}
                  y="12"
                  width="12"
                  height="12"
                  fill="#ffc96b"
                />
              ))}
            </g>
          </Hit>
          {/* ticket office */}
          <Hit id="ticket_office" label="Ticketkasse">
            <g transform="translate(410 405)">
              <rect
                x="-14"
                y="0"
                width={u.ticket_office >= 3 ? 40 : 28}
                height="22"
                fill="#a26c3d"
              />
              <polygon
                points={`-18,2 ${u.ticket_office >= 3 ? 12 : 6},-12 ${u.ticket_office >= 3 ? 42 : 30},2`}
                fill={colors.roof}
              />
            </g>
          </Hit>
          {/* kiosk */}
          {u.kiosk > 0 ? (
            <Hit id="kiosk" label="Kiosk">
              <g transform="translate(200 410)">
                <rect x="-18" y="0" width="36" height="22" fill="#7a4c2a" />
                {Array.from({ length: Math.min(4, u.kiosk) }, (_, i) => (
                  <polygon
                    key={i}
                    points={`${-50 - i * 22},8 ${-40 - i * 22},-4 ${-30 - i * 22},8`}
                    fill={i % 2 ? "#c8352e" : "#f4f8fc"}
                  />
                ))}
              </g>
            </Hit>
          ) : null}
          {/* flags */}
          <Hit id="marketing" label="Marketing">
            {Array.from(
              { length: Math.min(8, u.marketing > 0 ? u.marketing + 1 : 0) },
              (_, i) => (
                <g key={i} transform={`translate(${470 + i * 14} 400)`}>
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="-34"
                    stroke="#8e99a6"
                    strokeWidth="2"
                  />
                  <rect
                    x="0"
                    y="-34"
                    width="10"
                    height="7"
                    fill={["#13294b", "#d6ae5b", "#9fd6f5"][i % 3]}
                  />
                </g>
              ),
            )}
          </Hit>
          {/* Phase 04 buildings */}
          <Site2D
            id="hotel"
            label="Hotel"
            x={18}
            y={440}
            w={44}
            h={34}
            color="#e9e2d3"
            s={site("hotel")}
          />
          <Site2D
            id="guesthouse"
            label="Gästehaus"
            x={78}
            y={448}
            w={30}
            h={26}
            color="#7a4c2a"
            s={site("guesthouse")}
          />
          <Site2D
            id="restaurant"
            label="Restaurant"
            x={124}
            y={452}
            w={34}
            h={22}
            color="#a26c3d"
            s={site("restaurant")}
          />
          <Site2D
            id="rental"
            label="Skiverleih"
            x={176}
            y={454}
            w={26}
            h={20}
            color="#7a4c2a"
            s={site("rental")}
          />
          <Site2D
            id="ski_school"
            label="Skischule"
            x={220}
            y={454}
            w={26}
            h={20}
            color="#a26c3d"
            s={site("ski_school")}
          />
          <Site2D
            id="souvenir_shop"
            label="Souvenirladen"
            x={264}
            y={456}
            w={22}
            h={18}
            color="#e9e2d3"
            s={site("souvenir_shop")}
          />
          <Site2D
            id="workshop"
            label="Werkstatt"
            x={384}
            y={452}
            w={30}
            h={22}
            color="#8e99a6"
            s={site("workshop")}
          />
          <Site2D
            id="vehicle_hall"
            label="Fahrzeughalle"
            x={430}
            y={448}
            w={44}
            h={26}
            color="#6f7c8b"
            s={site("vehicle_hall")}
          />
          <Site2D
            id="parking_garage"
            label="Parkhaus"
            x={500}
            y={444}
            w={40}
            h={30}
            color="#9ba3ac"
            s={site("parking_garage")}
          />
          <Site2D
            id="mountain_hut"
            label="Berghütte"
            x={672}
            y={64}
            w={28}
            h={18}
            color="#553420"
            s={site("mountain_hut")}
          />
          {/* Phase 06: summer offers and safety infrastructure */}
          <Site2D id="weather_station" label="Wetterstation" x={438} y={72} w={14} h={12} color="#8e99a6" s={site("weather_station")} />
          <Site2D id="rescue_station" label="Rettungsstation" x={458} y={96} w={26} h={16} color="#c8352e" s={site("rescue_station")} />
          <Site2D id="viewing_platform" label="Aussichtsplattform" x={96} y={150} w={26} h={6} color="#56606c" s={site("viewing_platform")} flat />
          <Site2D id="avalanche_protection" label="Lawinenverbauung" x={16} y={252} w={32} h={6} color="#56606c" s={site("avalanche_protection")} flat />
          <Site2D id="wind_protection" label="Windschutz" x={560} y={152} w={30} h={6} color="#7a4c2a" s={site("wind_protection")} flat />
          <Site2D id="hiking_trails" label="Wanderwege" x={448} y={204} w={20} h={8} color="#e9b824" s={site("hiking_trails")} flat />
          <Site2D id="bike_trails" label="Bike-Trails" x={700} y={286} w={26} h={8} color="#7b6247" s={site("bike_trails")} flat />
          <Site2D id="summer_toboggan" label="Sommerrodelbahn" x={456} y={300} w={22} h={14} color="#553420" s={site("summer_toboggan")} />
          <Site2D id="water_reservoir" label="Speichersee" x={700} y={340} w={44} h={16} color="#3d6f8e" s={site("water_reservoir")} flat />
          <Site2D id="bike_rental" label="Bike-Verleih" x={730} y={402} w={30} h={18} color="#7a4c2a" s={site("bike_rental")} />
          <Site2D
            id="panorama_restaurant"
            label="Panorama-Restaurant"
            x={40}
            y={118}
            w={40}
            h={20}
            color="#8fb4cc"
            s={site("panorama_restaurant")}
          />
          {/* parking */}
          <Hit id="parking" label="Parkplatz">
            <rect
              x="580"
              y="430"
              width={120 + u.parking * 8}
              height="50"
              fill="#8f979f"
            />
            {Array.from({ length: cars }, (_, i) => (
              <rect
                key={i}
                x={586 + (i % 12) * 10 + Math.floor(i / 12) * 2}
                y={436 + Math.floor(i / 12) * 20}
                width="7"
                height="12"
                fill={["#c8352e", "#e8e8ea", "#1d2f4f", "#4c5a6b"][i % 4]}
              />
            ))}
          </Hit>
          </Season2D.Provider>
        </svg>
      </div>
      <div className="world-controls">
        <WeatherControl />
      </div>
      <div className="world__notice">
        <Icon name="info" size={16} />
        <span>{renderError ?? "Vereinfachte 2D-Ansicht aktiv."}</span>
        {render3d ? (
          <button
            className="status__action"
            onClick={() => gameController.retry3d()}
          >
            3D erneut versuchen
          </button>
        ) : (
          <button
            className="status__action"
            onClick={() => gameController.updateSettings({ render3d: true })}
          >
            3D aktivieren
          </button>
        )}
      </div>
    </div>
  );
}
