import { useEffect, useRef, useState } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore, type CameraView } from '../../app/store';
import { projectSnapshots } from '../../game/construction';
import { isFacilityId, type FacilityId } from '../../game/facilities';
import { staffByRole } from '../../game/management';
import { unlockedSites } from '../../game/upgrades';
import { WINTER_LOOK, worldLook } from '../../game/world';
import type { GameRenderer } from '../../render/GameRenderer';
import { currentHour, formatHour, isNightHour, setHourOverride } from '../../shared/timeOfDay';
import { Icon } from '../components/Icon';
import { WeatherChip, WeatherPanel } from '../components/WeatherPanel';
import { FallbackView } from './FallbackView';

/** Automation / diagnostics hooks (used by e2e tests and screenshots). */
export interface AlpineDebugApi {
  info: () => unknown;
  breakdown: (depth?: number) => Record<string, number>;
  pickAt: (clientX: number, clientY: number) => FacilityId | null;
  setTimeOfDay: (hour: number | null) => void;
  setView: (view: CameraView, instant?: boolean) => void;
  select: (id: FacilityId | null) => void;
  project: (id: FacilityId) => { x: number; y: number; visible: boolean } | null;
  focus: (id: FacilityId, distance?: number) => void;
}

declare global {
  interface Window {
    __alpineDebug?: () => unknown;
    __alpine?: AlpineDebugApi;
  }
}

const VIEWS: { id: CameraView; label: string }[] = [
  { id: 'overview', label: 'Gesamtgebiet' },
  { id: 'village', label: 'Talstation & Dorf' },
  { id: 'lift', label: 'Schlepplift & Piste' },
  { id: 'chairlift', label: 'Sesselbahn' },
  { id: 'glacier', label: 'Gletscherhorn' },
  { id: 'larch', label: 'Lärchenhang' },
];

/** Chooses between the WebGL world and the 2D fallback. */
export function WorldView() {
  const renderMode = useAppStore((s) => s.renderMode);
  const quality = useAppStore((s) => s.settings.quality);
  if (renderMode === '2d') return <FallbackView />;
  return <ThreeWorld key={quality} />;
}

function ThreeWorld() {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const [ready, setReady] = useState(false);
  const [fps, setFps] = useState<number | null>(null);
  const showFps = useAppStore((s) => s.settings.showFps);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    // Three.js is loaded lazily so the UI (and the 2D fallback) never waits on it.
    import('../../render/GameRenderer')
      .then(({ GameRenderer, isWebGLAvailable }) => {
        if (cancelled || !containerRef.current) return;
        if (!isWebGLAvailable()) {
          gameController.reportRenderFailure('Dieses Gerät oder dieser Browser unterstützt kein WebGL 2 – die 2D-Ansicht ist aktiv.');
          return;
        }
        const { settings } = useAppStore.getState();
        let renderer: GameRenderer;
        try {
          renderer = new GameRenderer(containerRef.current, {
            quality: settings.quality,
            snowEffects: settings.snowEffects,
            batterySaver: settings.batterySaver,
            dayNight: settings.dayNight,
            onFailure: (msg) => gameController.reportRenderFailure(msg),
            onFps: (v) => setFps(v),
            onSelect: (id) => gameController.selectFacility(id),
            onCameraView: (view) => useAppStore.setState({ cameraView: view }),
          });
        } catch (err) {
          console.error(err);
          gameController.reportRenderFailure('Die 3D-Grafik konnte nicht gestartet werden – die 2D-Ansicht ist aktiv.');
          return;
        }
        rendererRef.current = renderer;
        window.__alpineDebug = () => renderer.debugInfo();
        window.__alpine = {
          info: () => renderer.debugInfo(),
          breakdown: (depth?: number) => renderer.drawBreakdown(depth),
          pickAt: (x, y) => renderer.pick(x, y),
          setTimeOfDay: (hour) => setHourOverride(hour),
          setView: (view, instant = true) => renderer.setView(view, instant),
          select: (id) => gameController.selectFacility(id),
          project: (id) => (isFacilityId(id) ? renderer.projectFacility(id) : null),
          focus: (id, distance) => {
            if (isFacilityId(id)) renderer.focusFacility(id, distance);
          },
        };
        const sync = () => {
          const s = useAppStore.getState();
          renderer.sync({
            upgrades: s.game.upgrades,
            economy: s.economy,
            snowDepth: s.game.snowDepth,
            projects: projectSnapshots(s.game),
            unlocked: unlockedSites(s.game),
            staff: { counts: staffByRole(s.game) },
            look: s.settings.seasonLook === 'winter' ? WINTER_LOOK : worldLook(s.game),
          });
        };
        sync();
        // phone portrait: the bottom panel covers part of the world → shift the view above it
        const measureInset = () => {
          const host = containerRef.current;
          const panel = document.querySelector<HTMLElement>('[data-testid="panel"]');
          if (!host || !panel) return renderer.setBottomInset(0);
          const c = host.getBoundingClientRect();
          const r = panel.getBoundingClientRect();
          renderer.setBottomInset(r.width >= c.width * 0.6 ? Math.max(0, c.bottom - r.top) : 0);
        };
        const insetTimers: number[] = [];
        const scheduleInset = () => {
          insetTimers.splice(0).forEach((t) => window.clearTimeout(t));
          for (const ms of [0, 120, 320, 600]) insetTimers.push(window.setTimeout(measureInset, ms));
        };
        scheduleInset();
        window.addEventListener('resize', scheduleInset);
        const initial = useAppStore.getState();
        renderer.setSelected(initial.selectedFacility);
        let lastFx = initial.purchaseFx?.n ?? 0;
        let lastCam = initial.cameraRequest?.n ?? 0;
        let lastFocus = initial.focusRequest?.n ?? 0;
        const unsubStore = useAppStore.subscribe((s, prev) => {
          if (s.panel !== prev.panel || s.panelExpanded !== prev.panelExpanded) scheduleInset();
          if (s.game !== prev.game || s.economy !== prev.economy) sync();
          if (s.settings !== prev.settings) {
            if (s.settings.seasonLook !== prev.settings.seasonLook) sync();
            renderer.setEffects({ snowEffects: s.settings.snowEffects, batterySaver: s.settings.batterySaver, dayNight: s.settings.dayNight });
          }
          if (s.selectedFacility !== prev.selectedFacility) renderer.setSelected(s.selectedFacility);
          if (s.purchaseFx && s.purchaseFx.n !== lastFx) {
            lastFx = s.purchaseFx.n;
            renderer.playPurchaseEffect(s.purchaseFx.id as Parameters<GameRenderer['playPurchaseEffect']>[0]);
          }
          if (s.cameraRequest && s.cameraRequest.n !== lastCam) {
            lastCam = s.cameraRequest.n;
            renderer.setView(s.cameraRequest.view);
          }
          if (s.focusRequest && s.focusRequest.n !== lastFocus) {
            lastFocus = s.focusRequest.n;
            renderer.focusSelected();
          }
        });
        unsubscribe = () => {
          unsubStore();
          window.removeEventListener('resize', scheduleInset);
          insetTimers.forEach((t) => window.clearTimeout(t));
        };
        setReady(true);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) gameController.reportRenderFailure('Die 3D-Grafik konnte nicht geladen werden – die 2D-Ansicht ist aktiv.');
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
      rendererRef.current?.dispose();
      rendererRef.current = null;
      delete window.__alpineDebug;
      delete window.__alpine;
    };
  }, []);

  return (
    <div className="world" ref={containerRef} data-testid="world-3d" data-ready={ready}>
      {!ready ? <div className="world__loading">3D-Welt wird aufgebaut …</div> : null}
      {ready ? <WorldControls /> : null}
      {showFps && fps !== null ? <span className="world__fps">{fps} FPS</span> : null}
    </div>
  );
}

/** Camera presets and the (purely visual) clock. */
function WorldControls() {
  const view = useAppStore((s) => s.cameraView);
  const dayNight = useAppStore((s) => s.settings.dayNight);
  const chairBuilt = useAppStore((s) => s.game.upgrades.chairlift > 0);
  const sheetOpen = useAppStore((s) => s.selectedFacility !== null);
  const [open, setOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [hour, setHour] = useState(() => currentHour(dayNight));

  useEffect(() => {
    const t = window.setInterval(() => setHour(currentHour(dayNight)), 2000);
    setHour(currentHour(dayNight));
    return () => window.clearInterval(t);
  }, [dayNight]);

  const views = VIEWS.filter((v) => v.id !== 'chairlift' || chairBuilt);
  const night = isNightHour(hour);

  return (
    <div className={sheetOpen ? 'world-controls world-controls--sheet' : 'world-controls'}>
      <button
        className="world-chip"
        onClick={() => gameController.updateSettings({ dayNight: dayNight === 'cycle' ? 'day' : 'cycle' })}
        aria-label={dayNight === 'cycle' ? `Tageszeit ${formatHour(hour)} – tippen für «Immer Tag»` : 'Immer Tag – tippen für Tag-Nacht-Zyklus'}
        data-testid="clock"
      >
        <Icon name={night ? 'moon' : 'sun'} size={16} />
        <span>{dayNight === 'cycle' ? formatHour(hour) : 'Immer Tag'}</span>
      </button>
      <div className={`view-switch ${open ? 'is-open' : ''}`}>
        <button className="world-chip" onClick={() => {
            setOpen((o) => !o);
            setWeatherOpen(false);
          }} aria-expanded={open} aria-label="Ansicht wählen" data-testid="view-toggle">
          <Icon name="view" size={16} />
          <span>{VIEWS.find((v) => v.id === view)?.label ?? 'Freie Ansicht'}</span>
        </button>
        {open ? (
          <div className="view-switch__menu" role="menu">
            {views.map((v) => (
              <button
                key={v.id}
                role="menuitemradio"
                aria-checked={v.id === view}
                className={v.id === view ? 'is-active' : ''}
                onClick={() => {
                  gameController.setCameraView(v.id);
                  setOpen(false);
                }}
                data-testid={`view-${v.id}`}
              >
                {v.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="weather-wrap">
        <WeatherChip
          open={weatherOpen}
          onToggle={() => {
            setWeatherOpen((o) => !o);
            setOpen(false);
          }}
        />
        {weatherOpen ? <WeatherPanel onClose={() => setWeatherOpen(false)} /> : null}
      </div>
    </div>
  );
}
