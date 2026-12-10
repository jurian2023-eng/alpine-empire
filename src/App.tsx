import { useAppStore } from './app/store';
import { Hud } from './ui/components/Hud';
import { NavBar } from './ui/components/NavBar';
import { ResortStatus } from './ui/components/ResortStatus';
import { ErrorScreen, IntroDialog, LoadingScreen, OfflineReportDialog, SuspendedOverlay, TitleScreen } from './ui/components/Screens';
import { Toasts } from './ui/components/Toasts';
import { FacilitySheet } from './ui/components/FacilitySheet';
import { Icon } from './ui/components/Icon';
import { gameController } from './app/gameController';
import { BuildPanel } from './ui/panels/BuildPanel';
import { FinancePanel } from './ui/panels/FinancePanel';
import { SettingsPanel } from './ui/panels/SettingsPanel';
import { WorldView } from './ui/world/WorldView';

const PANEL_TITLES = { build: 'Ausbau', finance: 'Finanzen', settings: 'Optionen' } as const;

export function App() {
  const phase = useAppStore((s) => s.phase);
  const panel = useAppStore((s) => s.panel);
  const suspended = useAppStore((s) => s.suspended);
  const hasReport = useAppStore((s) => s.offlineReport !== null);
  const hasSelection = useAppStore((s) => s.selectedFacility !== null);
  const playing = phase === 'playing';

  return (
    <div className={`app phase-${phase} ${playing && panel !== 'resort' ? 'has-panel' : ''}`}>
      {phase !== 'loading' ? <WorldView /> : null}
      {playing ? (
        <>
          <Hud />
          {panel === 'resort' ? (
            hasSelection ? <FacilitySheet /> : <ResortStatus />
          ) : (
            <aside className="panel" aria-label={PANEL_TITLES[panel]} data-testid="panel">
              <div className="panel__head">
                <h2>{PANEL_TITLES[panel]}</h2>
                <button className="icon-btn" onClick={() => gameController.setPanel('resort')} aria-label="Schliessen" data-testid="panel-close">
                  <Icon name="close" size={20} />
                </button>
              </div>
              {panel === 'build' ? <BuildPanel /> : panel === 'finance' ? <FinancePanel /> : <SettingsPanel />}
            </aside>
          )}
          <NavBar />
        </>
      ) : null}
      {phase === 'loading' ? <LoadingScreen /> : null}
      {phase === 'title' ? <TitleScreen /> : null}
      {phase === 'intro' ? <IntroDialog /> : null}
      {playing && hasReport ? <OfflineReportDialog /> : null}
      {phase === 'error' ? <ErrorScreen /> : null}
      {suspended ? <SuspendedOverlay /> : null}
      <Toasts />
    </div>
  );
}
