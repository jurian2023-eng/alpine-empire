import { logError } from './diagnostics';
import { useAppStore } from './store';

/**
 * Service worker registration (production builds only). The worker
 * (public/sw.js template, filled at build time) precaches every start
 * resource under a versioned cache, so the game starts offline. A new
 * version is installed in the background and waits; the player decides when
 * to switch (after the game has been saved) – old and new files never mix.
 */
let waiting: ServiceWorker | null = null;
let reloading = false;
/** Set only by applyUpdate(): the page never reloads on its own. */
let updateRequested = false;

function markWaiting(worker: ServiceWorker | null): void {
  if (!worker) return;
  waiting = worker;
  useAppStore.setState({ updateAvailable: true });
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator)) return;
  // Service workers require a secure context (https or localhost).
  if (!window.isSecureContext) return;

  // The update is applied by the new worker taking control – reload once,
  // and only after the player asked for it (the first install also fires
  // controllerchange via clients.claim()).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !updateRequested) return;
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((reg) => {
      // a worker may already be waiting from an earlier visit
      if (reg.waiting && navigator.serviceWorker.controller) markWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        // Only an *update* needs the hint: a page was already controlled when
        // the new worker appeared. Checked here, not at 'installed' – WebKit may
        // report the first worker as controller by then (clients.claim race).
        const isUpdate = navigator.serviceWorker.controller !== null;
        if (!isUpdate) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed') markWaiting(worker);
        });
      });
      const check = () => {
        if (document.visibilityState === 'visible' && navigator.onLine !== false) reg.update().catch(() => undefined);
      };
      document.addEventListener('visibilitychange', check);
      window.setInterval(check, 30 * 60 * 1000);
    })
    .catch((err: unknown) => {
      // e.g. inside sandboxed iframes – the game still runs, just not offline
      logError('error', `Service Worker nicht registriert: ${err instanceof Error ? err.message : String(err)}`);
    });
}

/**
 * Activates the waiting version. The caller saves the game first; the page
 * reloads when the new worker has taken over.
 */
export function applyUpdate(): boolean {
  if (!waiting) return false;
  updateRequested = true;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  return true;
}
