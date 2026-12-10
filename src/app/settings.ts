import type { KeyValueStorage } from '../game/save/storage';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface Settings {
  quality: GraphicsQuality;
  /** false = use the lightweight 2D overview instead of WebGL. */
  render3d: boolean;
  snowEffects: boolean;
  /** Caps rendering at 30 fps to save battery. */
  batterySaver: boolean;
  showFps: boolean;
}

export const SETTINGS_KEY = 'alpine-empire.settings';

export function detectDefaultQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 4;
  if (memory <= 2 || cores <= 2) return 'low';
  if (coarse) return 'medium';
  return 'high';
}

export function defaultSettings(): Settings {
  return {
    quality: detectDefaultQuality(),
    render3d: true,
    snowEffects: true,
    batterySaver: false,
    showFps: false,
  };
}

export function loadSettings(storage: KeyValueStorage | null): Settings {
  const defaults = defaultSettings();
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const data = JSON.parse(raw) as Partial<Settings>;
    return {
      quality: data.quality === 'low' || data.quality === 'medium' || data.quality === 'high' ? data.quality : defaults.quality,
      render3d: typeof data.render3d === 'boolean' ? data.render3d : defaults.render3d,
      snowEffects: typeof data.snowEffects === 'boolean' ? data.snowEffects : defaults.snowEffects,
      batterySaver: typeof data.batterySaver === 'boolean' ? data.batterySaver : defaults.batterySaver,
      showFps: typeof data.showFps === 'boolean' ? data.showFps : defaults.showFps,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(storage: KeyValueStorage | null, settings: Settings): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* settings are non-critical */
  }
}
