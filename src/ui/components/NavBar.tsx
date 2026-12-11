import { gameController } from '../../app/gameController';
import { useAppStore, type PanelId } from '../../app/store';
import { Icon } from './Icon';

const TABS: { id: PanelId; label: string; icon: string }[] = [
  { id: 'resort', label: 'Skigebiet', icon: 'mountain' },
  { id: 'construct', label: 'Bauen', icon: 'crane' },
  { id: 'build', label: 'Ausbau', icon: 'up' },
  { id: 'management', label: 'Betrieb', icon: 'users' },
  { id: 'finance', label: 'Finanzen', icon: 'finance' },
  { id: 'settings', label: 'Optionen', icon: 'settings' },
];

export function NavBar() {
  const panel = useAppStore((s) => s.panel);
  const projects = useAppStore((s) => s.game.construction.projects.length);
  const hint = useAppStore((s) => !s.game.tutorial.firstUpgradeDone);
  const autopilot = useAppStore((s) => s.game.management.autopilot.enabled && s.game.management.managers.ceo > 0);
  return (
    <nav className="nav" aria-label="Hauptmenü">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          className={`nav__tab ${panel === tab.id ? 'is-active' : ''} ${hint && tab.id === 'build' && panel !== 'build' ? 'has-hint' : ''}`}
          onClick={() => gameController.setPanel(panel === tab.id && tab.id !== 'resort' ? 'resort' : tab.id)}
          aria-pressed={panel === tab.id}
          data-testid={`nav-${tab.id}`}
        >
          <Icon name={tab.icon} size={22} />
          <span>{tab.label}</span>
          {tab.id === 'management' && autopilot ? <span className="nav__dot" data-testid="nav-autopilot" aria-label="Autopilot aktiv" /> : null}
          {tab.id === 'construct' && projects > 0 ? (
            <span className="nav__count" data-testid="nav-projects" aria-label={`${projects} Bauprojekte`}>
              {projects}
            </span>
          ) : null}
        </button>
      ))}
    </nav>
  );
}
