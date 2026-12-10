import { describe, expect, it } from 'vitest';
import { formatCHF, formatDuration, formatNumber, formatSignedCHF } from '../../src/game/format';

describe('format', () => {
  it('formats Swiss numbers', () => {
    expect(formatNumber(1234567)).toBe('1.23 Mio.');
    expect(formatNumber(12345).replace(/[’']/g, "'")).toBe("12'345");
    expect(formatCHF(500)).toBe('CHF 500');
    expect(formatNumber(Number.NaN)).toBe('–');
  });

  it('formats signed amounts', () => {
    expect(formatSignedCHF(120)).toBe('+CHF 120');
    expect(formatSignedCHF(-120)).toBe('−CHF 120');
    expect(formatSignedCHF(0.2)).toBe('CHF 0');
  });

  it('formats durations in German', () => {
    expect(formatDuration(42)).toBe('42 Sek.');
    expect(formatDuration(8 * 3600 + 12 * 60)).toBe('8 Std. 12 Min.');
    expect(formatDuration(26 * 3600)).toBe('1 Tag 2 Std.');
    expect(formatDuration(-1)).toBe('–');
  });
});
