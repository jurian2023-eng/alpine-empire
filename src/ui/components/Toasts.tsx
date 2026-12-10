import { useAppStore } from '../../app/store';
import { Icon } from './Icon';

const ICONS = { success: 'check', info: 'info', warning: 'warning', error: 'warning' } as const;

export function Toasts() {
  const toasts = useAppStore((s) => s.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.kind}`}>
          <Icon name={ICONS[t.kind]} size={18} />
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
