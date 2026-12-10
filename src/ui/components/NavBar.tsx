import { gameController } from '../../app/gameController';
import { useAppStore, type PanelId } from '../../app/store';
import { Icon } from './Icon';

const TABS: { id: PanelId; label: string; icon: string }[] = [
  { id: 'resort', label: 'Skigebiet', icon: 'mountain' },
  { id: 'build', label: 'Ausbau', icon: 'build' },
  { id: 'finance', label: 'Finanzen', icon: 'finance' },
  { id: 'settings', label: 'Optionen', icon: 'settings' },
];

export function NavBar() {
  const panel = useAppStore((s) => s.panel);
  const hint = useAppStore((s) => !s.game.tutorial.firstUpgradeDone);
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
        </button>
      ))}
    </nav>
  );
}
