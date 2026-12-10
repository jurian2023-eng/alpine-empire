/**
 * Visual time of day (no Three.js dependency, shared by UI and renderer).
 * Purely cosmetic: the economy runs identically at every hour.
 */
export type DayNightMode = 'cycle' | 'day';

/** Real seconds per in-game day of the visual cycle (24 min). */
export const DAY_LENGTH_SECONDS = 24 * 60;
/** Hour at which every session starts (morning light). */
export const START_HOUR = 9.5;
/** Hour shown with "always daylight". */
export const FIXED_DAY_HOUR = 11.5;

const clock = {
  startedAt: typeof performance !== 'undefined' ? performance.now() : 0,
  override: null as number | null,
};

/** Current visual hour 0 … 24. */
export function currentHour(mode: DayNightMode, nowMs: number = performance.now()): number {
  if (clock.override !== null) return clock.override;
  if (mode === 'day') return FIXED_DAY_HOUR;
  const elapsed = (nowMs - clock.startedAt) / 1000;
  return (START_HOUR + (elapsed / DAY_LENGTH_SECONDS) * 24) % 24;
}

/** Pins the clock to an hour (debug/screenshots); null resumes the cycle. */
export function setHourOverride(hour: number | null): void {
  clock.override = hour === null ? null : ((hour % 24) + 24) % 24;
}

export function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function isNightHour(hour: number): boolean {
  return hour >= 18.6 || hour < 6.6;
}
