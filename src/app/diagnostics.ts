/**
 * Start-up diagnostics: an error log that survives reloads (localStorage,
 * capped) and a feature report. Helps when a device cannot start the game –
 * the player can open "Optionen → Diagnose" and copy the details.
 */
const ERROR_LOG_KEY = 'alpine-empire.errors';
const MAX_ENTRIES = 15;

export interface ErrorEntry {
  at: number;
  kind: 'error' | 'rejection' | 'render' | 'storage' | 'boot';
  message: string;
}

declare global {
  interface Window {
    /** Errors captured by the inline boot watchdog before the bundle ran. */
    __aeEarlyErrors?: { at: number; message: string }[];
    /** Set by the app once React has rendered – the watchdog stands down. */
    __aeBooted?: boolean;
  }
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readErrorLog(): ErrorEntry[] {
  try {
    const raw = storage()?.getItem(ERROR_LOG_KEY);
    const list = raw ? (JSON.parse(raw) as ErrorEntry[]) : [];
    return Array.isArray(list) ? list.slice(-MAX_ENTRIES) : [];
  } catch {
    return [];
  }
}

export function logError(kind: ErrorEntry['kind'], message: string): void {
  const entry: ErrorEntry = { at: Date.now(), kind, message: String(message).slice(0, 400) };
  try {
    const list = [...readErrorLog(), entry].slice(-MAX_ENTRIES);
    storage()?.setItem(ERROR_LOG_KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked – the log is best effort */
  }
}

export function clearErrorLog(): void {
  try {
    storage()?.removeItem(ERROR_LOG_KEY);
  } catch {
    /* ignore */
  }
}

let installed = false;

/** Global error capture (call once, as early as possible). */
export function installErrorCapture(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  for (const e of window.__aeEarlyErrors ?? []) logError('boot', e.message);
  window.__aeEarlyErrors = [];
  window.addEventListener('error', (e) => {
    const where = e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : '';
    logError('error', `${e.message}${where}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason instanceof Error ? e.reason.message : String(e.reason);
    logError('rejection', reason);
  });
}

/** Marks a successful start so the inline watchdog does not show its notice. */
export function markBooted(): void {
  window.__aeBooted = true;
  document.getElementById('ae-boot-notice')?.remove();
}

export interface FeatureReport {
  userAgent: string;
  webgl2: boolean;
  webgl1: boolean;
  localStorage: boolean;
  serviceWorker: boolean;
  serviceWorkerControlled: boolean;
  standalone: boolean;
  persisted: boolean | null;
  storageEstimate: string | null;
  deviceMemory: number | null;
  cores: number | null;
  screen: string;
  pixelRatio: number;
}

function canContext(type: 'webgl2' | 'webgl'): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext(type) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export async function featureReport(): Promise<FeatureReport> {
  const nav = navigator as Navigator & { deviceMemory?: number; standalone?: boolean };
  let localStorageOk = false;
  try {
    const s = window.localStorage;
    s.setItem('alpine-empire.probe', '1');
    s.removeItem('alpine-empire.probe');
    localStorageOk = true;
  } catch {
    localStorageOk = false;
  }
  let persisted: boolean | null = null;
  let estimate: string | null = null;
  try {
    if (navigator.storage?.persisted) persisted = await navigator.storage.persisted();
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (est.usage !== undefined && est.quota !== undefined) {
        estimate = `${(est.usage / 1048576).toFixed(1)} MB von ${(est.quota / 1048576).toFixed(0)} MB`;
      }
    }
  } catch {
    /* not supported */
  }
  return {
    userAgent: navigator.userAgent,
    webgl2: canContext('webgl2'),
    webgl1: canContext('webgl'),
    localStorage: localStorageOk,
    serviceWorker: 'serviceWorker' in navigator,
    serviceWorkerControlled: !!navigator.serviceWorker?.controller,
    standalone: window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true,
    persisted,
    storageEstimate: estimate,
    deviceMemory: nav.deviceMemory ?? null,
    cores: navigator.hardwareConcurrency ?? null,
    screen: `${window.screen?.width ?? 0}×${window.screen?.height ?? 0}`,
    pixelRatio: window.devicePixelRatio || 1,
  };
}

/**
 * Asks the browser to keep this site's storage (no eviction under storage
 * pressure). Safari may still clear script-writable storage of sites not
 * visited for a while – the export function remains the real backup.
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}
