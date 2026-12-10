import { useEffect, useRef, useState } from 'react';
import { gameController } from '../../app/gameController';
import { useAppStore } from '../../app/store';
import type { GameRenderer } from '../../render/GameRenderer';
import { Icon } from '../components/Icon';
import { FallbackView } from './FallbackView';

declare global {
  interface Window {
    __alpineDebug?: () => unknown;
  }
}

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
          gameController.reportRenderFailure('Dieses Gerät oder dieser Browser unterstützt kein WebGL.');
          return;
        }
        const { settings } = useAppStore.getState();
        let renderer: GameRenderer;
        try {
          renderer = new GameRenderer(containerRef.current, {
            quality: settings.quality,
            snowEffects: settings.snowEffects,
            batterySaver: settings.batterySaver,
            onFailure: (msg) => gameController.reportRenderFailure(msg),
            onFps: (v) => setFps(v),
          });
        } catch (err) {
          console.error(err);
          gameController.reportRenderFailure('Die 3D-Grafik konnte nicht gestartet werden.');
          return;
        }
        rendererRef.current = renderer;
        window.__alpineDebug = () => renderer.debugInfo();
        const sync = () => {
          const s = useAppStore.getState();
          renderer.sync({ upgrades: s.game.upgrades, economy: s.economy, snowDepth: s.game.snowDepth });
        };
        sync();
        let lastFx = useAppStore.getState().purchaseFx?.n ?? 0;
        unsubscribe = useAppStore.subscribe((s, prev) => {
          if (s.game !== prev.game || s.economy !== prev.economy) sync();
          if (s.settings !== prev.settings) renderer.setEffects({ snowEffects: s.settings.snowEffects, batterySaver: s.settings.batterySaver });
          if (s.purchaseFx && s.purchaseFx.n !== lastFx) {
            lastFx = s.purchaseFx.n;
            renderer.playPurchaseEffect(s.purchaseFx.id as Parameters<GameRenderer['playPurchaseEffect']>[0]);
          }
        });
        setReady(true);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) gameController.reportRenderFailure('Die 3D-Grafik konnte nicht geladen werden.');
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
      rendererRef.current?.dispose();
      rendererRef.current = null;
      delete window.__alpineDebug;
    };
  }, []);

  return (
    <div className="world" ref={containerRef} data-testid="world-3d" data-ready={ready}>
      {!ready ? <div className="world__loading">3D-Welt wird aufgebaut …</div> : null}
      {ready ? (
        <button className="world__camera" onClick={() => rendererRef.current?.resetCamera()} aria-label="Ansicht zurücksetzen" title="Ansicht zurücksetzen">
          <Icon name="camera" size={20} />
        </button>
      ) : null}
      {showFps && fps !== null ? <span className="world__fps">{fps} FPS</span> : null}
    </div>
  );
}
