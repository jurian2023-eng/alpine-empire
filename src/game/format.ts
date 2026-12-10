/** Swiss number formatting helpers (de-CH, apostrophe thousands separator). */

const intFmt = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoDecimal = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '–';
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1e9) return `${sign}${twoDecimal.format(abs / 1e9)} Mrd.`;
  if (abs >= 1e6) return `${sign}${twoDecimal.format(abs / 1e6)} Mio.`;
  return `${sign}${intFmt.format(abs)}`;
}

export function formatCHF(value: number): string {
  return `CHF ${formatNumber(value)}`;
}

export function formatSignedCHF(value: number): string {
  if (!Number.isFinite(value)) return '–';
  const rounded = Math.round(value);
  if (rounded === 0) return 'CHF 0';
  return `${value > 0 ? '+' : '−'}CHF ${formatNumber(Math.abs(value))}`;
}

export function formatPercent(value01: number): string {
  return `${intFmt.format(Math.round(value01 * 100))} %`;
}

export function formatDecimal(value: number): string {
  return oneDecimal.format(value);
}

/** Human readable duration in German, e.g. "8 Std. 12 Min." */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '–';
  const s = Math.floor(seconds);
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} ${days === 1 ? 'Tag' : 'Tage'}`);
  if (hours) parts.push(`${hours} Std.`);
  if (minutes && days === 0) parts.push(`${minutes} Min.`);
  if (parts.length === 0) parts.push(`${secs} Sek.`);
  return parts.join(' ');
}
