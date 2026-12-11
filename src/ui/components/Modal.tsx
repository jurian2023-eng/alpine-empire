import { useEffect, useRef, type ReactNode } from 'react';

export function Modal({ children, labelledBy, className = '', onClose }: { children: ReactNode; labelledBy: string; className?: string; onClose?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    // preventScroll: long dialogs (reports) open at their top, not at the focused button
    el?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop">
      <div ref={ref} className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  text,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal labelledBy="confirm-title" onClose={onCancel} className="modal--small">
      <h2 id="confirm-title" className="modal__title">{title}</h2>
      <div className="modal__text">{text}</div>
      <div className="modal__actions">
        <button className="btn btn--ghost" onClick={onCancel} data-autofocus>
          Abbrechen
        </button>
        <button className={`btn ${danger ? 'btn--danger' : 'btn--gold'}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
