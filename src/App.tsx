import { useEffect } from 'react';
import { markBooted } from './app/diagnostics';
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
import { ConstructPanel } from './ui/panels/ConstructPanel';
import { FinancePanel } from './ui/panels/FinancePanel';
import { ManagementPanel } from './ui/panels/ManagementPanel';
import { SettingsPanel } from './ui/panels/SettingsPanel';
import { WorldView } from './ui/world/WorldView';

const PANEL_TITLES = { construct: 'Bauen', build: 'Ausbau', management: 'Betrieb', finance: 'Finanzen', settings: 'Optionen' } as const;

export function App() {
  const phase = useAppStore((s) => s.phase);
  const panel = useAppStore((s) => s.panel);
  const suspended = useAppStore((s) => s.suspended);
  const hasReport = useAppStore((s) => s.offlineReport !== null);
  const hasSelection = useAppStore((s) => s.selectedFacility !== null);
  const playing = phase === 'playing';
  const updateAvailable = useAppStore((s) => s.updateAvailable);
  const panelExpanded = useAppStore((s) => s.panelExpanded);
  useEffect(() => markBooted(), []);

  return (
    <div className={`app phase-${phase} ${playing && panel !== 'resort' ? 'has-panel' : ''}`}>
      {phase !== 'loading' ? <WorldView /> : null}
      {playing ? (
        <>
          <Hud />
          {panel === 'resort' ? (
            hasSelection ? <FacilitySheet /> : <ResortStatus />
          ) : (
            <aside className={`panel ${panelExpanded ? 'is-expanded' : ''}`} aria-label={PANEL_TITLES[panel]} data-testid="panel">
              <div className="panel__head">
                <h2>{PANEL_TITLES[panel]}</h2>
                <div className="panel__head-actions">
                  <button
                    className="icon-btn panel__expand"
                    onClick={() => useAppStore.setState({ panelExpanded: !panelExpanded })}
                    aria-label={panelExpanded ? 'Verkleinern' : 'Vergrössern'}
                    aria-expanded={panelExpanded}
                    data-testid="panel-expand"
                  >
                    <Icon name="up" size={20} className={panelExpanded ? 'is-flipped' : undefined} />
                  </button>
                  <button className="icon-btn" onClick={() => gameController.setPanel('resort')} aria-label="Schliessen" data-testid="panel-close">
                    <Icon name="close" size={20} />
                  </button>
                </div>
              </div>
              {panel === 'construct' ? (
                <ConstructPanel />
              ) : panel === 'build' ? (
                <BuildPanel />
              ) : panel === 'management' ? (
                <ManagementPanel />
              ) : panel === 'finance' ? (
                <FinancePanel />
              ) : (
                <SettingsPanel />
              )}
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
      {updateAvailable && phase !== 'loading' ? (
        <div className="update-banner" role="status" data-testid="update-banner">
          <Icon name="download" size={16} />
          <span>Neue Version verfügbar</span>
          <button className="status__action" onClick={() => gameController.installUpdate()} data-testid="update-apply">
            Speichern &amp; aktualisieren
          </button>
          <button className="icon-btn icon-btn--small" onClick={() => useAppStore.setState({ updateAvailable: false })} aria-label="Später">
            <Icon name="close" size={16} />
          </button>
        </div>
      ) : null}
      <Toasts />
    </div>
  );
}
